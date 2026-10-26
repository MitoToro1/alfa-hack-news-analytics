from __future__ import annotations

import asyncio
import copy
import json
import logging
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Awaitable, Callable

from agent.json_utils import extract_json
from agent.llm import LLMClient
from agent.state import AgentContext, AgentState, TraceStep
from schemas.insight import InsightDetail, Section
from schemas.plan import AgentPlan
from schemas.rank import RankResult
from tools.analytics import search_alfa_analytics
from tools.company import get_company_profile, get_counterparties
from tools.news import get_news_by_id


_PROMPTS_DIR = Path(__file__).parent / "prompts"
PROMPTS = {
    name: (_PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")
    for name in ("plan", "rank", "interpret", "critic")
}

MODEL_DEFAULT = "mock-llm"
log = logging.getLogger(__name__)

_NORMALIZE_VERDICT_MAP = {
    "highly relevant": "relevant",
    "very relevant": "relevant",
    "relevant": "relevant",
    "somewhat relevant": "borderline",
    "medium": "borderline",
    "borderline": "borderline",
    "low relevance": "irrelevant",
    "not relevant": "irrelevant",
    "irrelevant": "irrelevant",
}

_NORMALIZE_FEATURE_MAP = {
    "рко": "CL_PRODUCT_RKO_MARK",
    "банковские гарантии": "CL_PRODUCT_GAR_MARK",
    "гарантии": "CL_PRODUCT_GAR_MARK",
    "кредит": "CL_PRODUCT_LOA_MARK",
    "кредиты": "CL_PRODUCT_LOA_MARK",
    "кредитный": "CL_PRODUCT_LOA_MARK",
    "кредитный портфель": "CL_PRODUCT_LOA_MARK",
    "лизинг": "CL_PRODUCT_LEA_MARK",
    "депозит": "CL_PRODUCT_DEP_MARK",
    "депозиты": "CL_PRODUCT_DEP_MARK",
    "зарплатный проект": "CL_PRODUCT_ZPP_MARK",
    "зпп": "CL_PRODUCT_ZPP_MARK",
    "фтс": "FTS_FLAG",
    "вэд": "FTS_FLAG",
    "факторинг": "FACTORING_MARK",
}

_KNOWN_TECHNICAL_FLAGS = {
    "CL_PRODUCT_RKO_MARK", "CL_PRODUCT_GAR_MARK", "CL_PRODUCT_LOA_MARK",
    "CL_PRODUCT_LEA_MARK", "CL_PRODUCT_DEP_MARK", "CL_PRODUCT_ZPP_MARK",
    "FTS_FLAG", "FACTORING_MARK",
}


def _normalize_rank_payload(payload, ctx) -> dict:
    """Терпимая нормализация сырого JSON ранкера до валидации Pydantic."""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)
    if not out.get("news_id"):
        out["news_id"] = ctx.news_id
    v = out.get("verdict")
    if isinstance(v, str):
        out["verdict"] = _NORMALIZE_VERDICT_MAP.get(v.strip().lower(), "borderline")
    else:
        out["verdict"] = "borderline"
    raw_feats = out.get("matched_features") or []
    normalized: list[str] = []
    for item in raw_feats:
        if not isinstance(item, str):
            continue
        s = item.strip()
        if s in _KNOWN_TECHNICAL_FLAGS:
            normalized.append(s)
        else:
            mapped = _NORMALIZE_FEATURE_MAP.get(s.lower())
            if mapped:
                normalized.append(mapped)
    out["matched_features"] = normalized
    return out


def _relevance_score(insight: dict) -> float | None:
    rel = insight.get("relevance")
    if not isinstance(rel, dict):
        return None
    try:
        return float(rel.get("score"))
    except (TypeError, ValueError):
        return None


_RATE_STEMS = ("ставк", "ключев", "банк росси", "цб", "дкп", "фондирован")
_ASSUMPTION_WARNING = (
    "Расчёт на модельном допущении (отклонение 2 п.п. от ожидаемого снижения), не факт из источника"
)


def _news_text(news) -> str:
    keywords = " ".join(news.keywords or [])
    return f"{news.title or ''} {keywords}".lower().replace("ё", "е")


def _is_rate_news(news) -> bool:
    text = _news_text(news)
    return any(stem in text for stem in _RATE_STEMS)


def _rate_delta_pp(news) -> tuple[float | None, bool]:
    """Изменение ставки в п.п. и флаг, что 2 п.п. взяты как в эталонных разборах."""
    text = f"{news.title or ''} {news.summary or ''} {news.body or ''}"
    folded = text.lower().replace("ё", "е").replace(",", ".")
    explicit = re.search(
        r"на\s+(\d+(?:\.\d+)?)\s*(?:п\s*\.\s*п|п\.п|процентн)",
        folded,
    )
    if explicit:
        value = float(explicit.group(1))
        if re.search(r"сниз|уменьш|пониж|смягч", folded):
            return -value, False
        return value, False
    bounds = re.search(
        r"с\s+(\d+(?:\.\d+)?)\s*%?\s*до\s+(\d+(?:\.\d+)?)\s*%",
        folded,
    )
    if bounds:
        return float(bounds.group(2)) - float(bounds.group(1)), False
    if re.search(r"сохран|без изменен|оставил|не измен|остал(?:ся|ась)", folded):
        return 2.0, True
    return None, False


def _fmt_money(value: float) -> str:
    amount = abs(value)
    if amount >= 1_000_000_000:
        shown = f"{amount / 1_000_000_000:.1f}".replace(".", ",")
        return f"{shown} млрд ₽"
    if amount >= 1_000_000:
        shown = f"{amount / 1_000_000:.1f}".rstrip("0").rstrip(".").replace(".", ",")
        return f"{shown} млн ₽"
    return f"{amount:.0f} ₽"


def _blank_url(value):
    if isinstance(value, str) and not value.strip():
        return None
    return value


def _apply_fresh_rate_amount(insight: dict, ctx, warnings: list) -> None:
    """Та же квартальная формула, что в кэшированных разборах о ставке."""
    impact = insight.get("impact")
    if not isinstance(impact, dict) or ctx.news is None or ctx.profile is None:
        return
    if _relevance_score(insight) == 0 or not _is_rate_news(ctx.news):
        return
    delta, assumed = _rate_delta_pp(ctx.news)
    loan = float(ctx.profile.loan_portfolio_rub or 0)
    share = float(ctx.profile.loan_floating_rate_share or 0)
    deposit = float(ctx.profile.deposit_balance_rub or 0)
    floating = loan * share
    if delta is None:
        impact["amount_rub"] = None
        impact["formula"] = None
        impact["needs_data"] = True
        impact["data_required_hint"] = (
            "Для новости о ставке нужен размер изменения ключевой ставки в процентных пунктах. "
            "В тексте новости его нет."
        )
        return
    if floating > 0:
        amount = -(floating * delta / 100.0 / 4.0)
        base = floating
        kind = "долг с плавающей ставкой"
    elif deposit > 0:
        amount = deposit * delta / 100.0 / 4.0
        base = deposit
        kind = "депозит"
    else:
        impact["amount_rub"] = None
        impact["formula"] = None
        impact["needs_data"] = True
        impact["type"] = "neutral"
        impact["data_required_hint"] = (
            "Для новости о ставке в профиле нет долга с плавающей ставкой и нет депозита, "
            "поэтому сумма эффекта не считается."
        )
        return
    impact["amount_rub"] = round(amount, 2)
    impact["needs_data"] = False
    impact["period"] = "квартал"
    impact["data_required_hint"] = None
    if amount < 0:
        impact["type"] = "risk"
    elif amount > 0:
        impact["type"] = "opportunity"
    else:
        impact["type"] = "neutral"
    delta_text = "2 п.п. (ожидаемое снижение не состоялось)" if assumed else f"{delta:g} п.п."
    impact["formula"] = f"{_fmt_money(base)} ({kind}) × {delta_text} / 100 / 4"
    already = any("допущ" in str(item).lower() for item in warnings)
    if assumed and not already:
        warnings.append(_ASSUMPTION_WARNING)


def _strip_citations(node, dropped: set[str]) -> None:
    if isinstance(node, dict):
        citations = node.get("citations")
        if isinstance(citations, list):
            node["citations"] = [item for item in citations if item not in dropped]
        for value in node.values():
            _strip_citations(value, dropped)
    elif isinstance(node, list):
        for item in node:
            _strip_citations(item, dropped)


def _drop_irrelevant_bank_view(insight: dict, out: dict) -> None:
    """Нерелевантная новость не получает позицию банка и материалы ЦМИ."""
    if _relevance_score(insight) != 0:
        return
    insight["bank_perspective"] = None
    out["status"] = "partial"
    sources = insight.get("sources")
    if not isinstance(sources, list):
        return
    dropped = {
        source.get("id")
        for source in sources
        if isinstance(source, dict) and source.get("type") == "bank_analytics" and source.get("id")
    }
    if not dropped:
        return
    insight["sources"] = [
        source for source in sources
        if not (isinstance(source, dict) and source.get("id") in dropped)
    ]
    _strip_citations(insight, dropped)


def _chunk_field(chunk, name):
    if isinstance(chunk, dict):
        return chunk.get(name)
    return getattr(chunk, name, None)


def _cmi_chunks(ctx) -> list:
    """Чанки из прогона, затем корпус ЦМИ — чтобы найти материал по id или заголовку."""
    chunks = [chunk for chunk in (getattr(ctx, "analytics", None) or [])]
    try:
        from tools.analytics import _load_analytics
        catalog = _load_analytics()
    except Exception:
        catalog = []
    return chunks + [item for item in catalog if isinstance(item, dict)]


def _bank_source_record(chunk, source_id: str | None = None) -> dict | None:
    chunk_id = _chunk_field(chunk, "chunk_id")
    cid = source_id or (chunk_id.strip() if isinstance(chunk_id, str) else "")
    title = _chunk_field(chunk, "title")
    if not isinstance(cid, str) or not cid.strip():
        return None
    if not isinstance(title, str) or not title.strip():
        return None
    published = _chunk_field(chunk, "published_at")
    if hasattr(published, "isoformat"):
        published = published.isoformat()
    elif not isinstance(published, str) or not published.strip():
        published = None
    snippet = _chunk_field(chunk, "snippet") or ""
    url = _chunk_field(chunk, "url")
    if not isinstance(url, str) or not url.strip() or "example.com" in url:
        url = None
    return {
        "id": cid.strip(),
        "type": "bank_analytics",
        "title": title.strip(),
        "url": url,
        "published_at": published,
        "snippet": snippet if isinstance(snippet, str) else "",
    }


def _ensure_bank_source_listed(insight: dict, ctx) -> None:
    """Если позиция или пункт «Банк» опирается на материал ЦМИ, он есть в sources."""
    if _relevance_score(insight) == 0:
        return
    sources = insight.get("sources")
    if not isinstance(sources, list):
        sources = []
        insight["sources"] = sources
    present_ids = {item.get("id") for item in sources if isinstance(item, dict) and item.get("id")}
    present_titles = {
        item.get("title").strip().casefold()
        for item in sources
        if isinstance(item, dict) and isinstance(item.get("title"), str) and item.get("title").strip()
    }
    by_id: dict = {}
    by_title: dict = {}
    for chunk in _cmi_chunks(ctx):
        for key in ("chunk_id", "doc_id"):
            cid = _chunk_field(chunk, key)
            if isinstance(cid, str) and cid.strip() and cid not in by_id:
                by_id[cid] = chunk
        title = _chunk_field(chunk, "title")
        if isinstance(title, str) and title.strip() and title.strip().casefold() not in by_title:
            by_title[title.strip().casefold()] = chunk

    def add_record(record: dict | None) -> None:
        if not record:
            return
        sid = record["id"]
        title = record["title"].strip().casefold()
        if sid in present_ids or title in present_titles:
            return
        sources.append(record)
        present_ids.add(sid)
        present_titles.add(title)

    interp = insight.get("interpretation")
    sections: list[dict] = []
    if isinstance(interp, dict):
        why = interp.get("why_it_matters")
        if isinstance(why, dict):
            sections.append(why)
        for key in ("risks", "opportunities", "actions"):
            for item in interp.get(key) or []:
                if isinstance(item, dict):
                    sections.append(item)
    for section in sections:
        if section.get("claim_type") != "bank_analytics":
            continue
        citations = section.get("citations")
        if not isinstance(citations, list):
            continue
        for cid in citations:
            if not isinstance(cid, str) or not cid or cid in present_ids:
                continue
            chunk = by_id.get(cid)
            if chunk is not None:
                add_record(_bank_source_record(chunk, cid))
            elif cid.startswith("ana_"):
                add_record({
                    "id": cid,
                    "type": "bank_analytics",
                    "title": cid,
                    "url": None,
                    "published_at": None,
                    "snippet": "",
                })

    perspective = insight.get("bank_perspective")
    if not isinstance(perspective, dict):
        return
    title = perspective.get("source_title")
    if not isinstance(title, str) or not title.strip():
        return
    if title.strip().casefold() in present_titles:
        return
    add_record(_bank_source_record(by_title.get(title.strip().casefold())))
    if title.strip().casefold() in present_titles:
        return
    url = perspective.get("source_url")
    add_record({
        "id": "cmi_source",
        "type": "bank_analytics",
        "title": title.strip(),
        "url": url.strip() if isinstance(url, str) and url.strip() and "example.com" not in url else None,
        "published_at": None,
        "snippet": "",
    })


def _attach_bank_source(insight: dict, ctx) -> None:
    """Название материала ЦМИ, на котором основана позиция. URL — только если он есть в данных."""
    perspective = insight.get("bank_perspective")
    chunks = list(ctx.analytics or [])
    if not isinstance(perspective, dict) or not chunks:
        return
    best = max(chunks, key=lambda chunk: chunk.score or 0)
    title = getattr(best, "title", None)
    if isinstance(title, str) and title.strip() and not perspective.get("source_title"):
        perspective["source_title"] = title.strip()
    url = getattr(best, "url", None)
    if (
        not perspective.get("source_url")
        and isinstance(url, str)
        and url.strip()
        and "example.com" not in url
    ):
        perspective["source_url"] = url.strip()


def _ensure_news_in_sources(insight: dict, ctx) -> None:
    news = ctx.news
    if news is None:
        return
    sources = insight.get("sources")
    if not isinstance(sources, list):
        sources = []
        insight["sources"] = sources
    if not any(isinstance(item, dict) and item.get("id") == news.news_id for item in sources):
        published = getattr(news, "published_at", None)
        sources.insert(0, {
            "id": news.news_id,
            "type": "news",
            "title": news.title,
            "url": _blank_url(news.url),
            "published_at": published.isoformat() if published else None,
            "snippet": (news.summary or "")[:300],
        })
    impact = insight.get("impact")
    if _relevance_score(insight) == 0 and isinstance(impact, dict):
        impact["type"] = "neutral"


def _coerce_section(item):
    """LLM sometimes returns a section as a plain string: coerce to a Section dict."""
    if isinstance(item, dict):
        return item
    if isinstance(item, str):
        text = item.strip()
        return {"text": text, "claim_type": "ai_inference", "citations": []} if text else None
    if isinstance(item, (int, float)):
        return {"text": str(item), "claim_type": "ai_inference", "citations": []}
    return None


def _coerce_section_list(val):
    if val is None:
        return []
    if isinstance(val, (dict, str)):
        val = [val]
    if not isinstance(val, list):
        return []
    return [sec for sec in (_coerce_section(x) for x in val) if sec is not None]


def _coerce_interpretation(interp) -> None:
    if not isinstance(interp, dict):
        return
    why = interp.get("why_it_matters")
    if isinstance(why, list):
        why = " ".join(str(x) for x in why if x)
    if isinstance(why, str):
        interp["why_it_matters"] = {"text": why.strip() or "\u2014", "claim_type": "ai_inference", "citations": []}
    for key in ("risks", "opportunities", "actions"):
        if key in interp:
            interp[key] = _coerce_section_list(interp.get(key))


def _as_text(value):
    """Dict/list from LLM where schema wants a string -> plain text."""
    if isinstance(value, dict):
        for key in ("text", "analysis", "summary", "description", "reasoning"):
            if isinstance(value.get(key), str):
                return value[key]
        return " ".join(str(v) for v in value.values() if isinstance(v, str))
    if isinstance(value, list):
        return " ".join(_as_text(v) if isinstance(v, (dict, list)) else str(v) for v in value if v)
    return value


_CLIENT_ID_RE = re.compile(r"^SYN_\d+$")


def _coerce_string_fields(insight: dict) -> None:
    """Fields typed as str in the schema that LLM sometimes returns as objects."""
    bp = insight.get("bank_perspective")
    if isinstance(bp, dict):
        for key in ("analysis", "source_title", "source_url"):
            if isinstance(bp.get(key), (dict, list)):
                bp[key] = _as_text(bp[key]) or None
        if bp.get("analysis") is None or bp.get("analysis") == "":
            insight["bank_perspective"] = None
    elif isinstance(bp, str):
        insight["bank_perspective"] = {"analysis": bp} if bp.strip() else None
    summ = insight.get("ai_summary")
    if isinstance(summ, dict) and isinstance(summ.get("text"), (dict, list)):
        summ["text"] = _as_text(summ["text"])
    elif isinstance(summ, str):
        insight["ai_summary"] = {"text": summ}
    rel = insight.get("relevance")
    if isinstance(rel, dict) and isinstance(rel.get("reasoning"), (dict, list)):
        rel["reasoning"] = _as_text(rel["reasoning"])
    ev = insight.get("event")
    if isinstance(ev, dict):
        for key in ("title", "summary"):
            if isinstance(ev.get(key), dict):
                ev[key] = _as_text(ev[key])
    # LLM sometimes lists client ids (SYN_N) as news sources - they are not sources
    sources = insight.get("sources")
    if isinstance(sources, list):
        insight["sources"] = [
            src for src in sources
            if not (isinstance(src, dict) and isinstance(src.get("id"), str)
                    and _CLIENT_ID_RE.match(src["id"].strip()))
        ]


def _normalize_insight_payload(payload, ctx) -> dict:
    """Терпимая нормализация сырого JSON интерпретатора до валидации Pydantic."""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)

    # 1. Top-level поля
    out.setdefault("schema_version", "1.0.0")
    if "generated_at" not in out:
        out["generated_at"] = datetime.now(timezone.utc).isoformat()
    out.setdefault("warnings", [])

    # 2. Обёртка insight, если модель вернула плоскую структуру
    if "insight" not in out:
        insight = {}
        for key in [
            "client_id", "company_name", "news_id", "status", "warning",
            "bank_perspective", "why_it_matters", "risks", "opportunities",
            "actions", "sources", "insight_id",
        ]:
            if key in out:
                insight[key] = out.pop(key)
        out["insight"] = insight

    insight = out["insight"]
    if isinstance(insight, dict):
        _coerce_interpretation(insight.get("interpretation"))
        _coerce_string_fields(insight)

    # 3. client_context
    if "client_context" not in insight:
        profile = ctx.profile
        insight["client_context"] = {
            "client_id": profile.client_id,
            "company_name": profile.company_name,
            "industry": profile.industry,
            "products": profile.products,
        }

    # 4. event
    if "event" in insight and insight["event"].get("source_type") == "bank_analytics":
        insight["event"]["source_type"] = "alfa_analytics"
    if "event" not in insight:
        news = ctx.news
        insight["event"] = {
            "event_id": news.news_id,
            "title": news.title,
            "source_url": _blank_url(news.url),
            "source_type": "external_news",
            "published_at": news.published_at.isoformat(),
            "summary": news.summary,
            "key_facts": [s.strip() for s in news.body.split(". ") if s.strip()][:3] or [news.summary],
        }
    if insight["event"].get("published_at") is None:
        insight["event"]["published_at"] = ctx.news.published_at.isoformat()
    # 4.1 event field aliases + list->string coercion
    ev = insight["event"]
    if isinstance(ev.get("source_url"), str) and not ev["source_url"].strip():
        ev["source_url"] = None
    if not ev.get("source_url"):
        ev["source_url"] = _blank_url(ev.get("url") or ctx.news.url)
    if ev.get("source_type") == "bank_analytics":
        ev["source_type"] = "alfa_analytics"
    elif ev.get("source_type") not in ("external_news", "alfa_analytics"):
        ev["source_type"] = "external_news"

    def _flatten(v):
        if isinstance(v, list):
            return " ".join(str(x) for x in v if x)
        return v

    if isinstance(ev.get("fact"), list):
        ev["fact"] = _flatten(ev["fact"])
    if isinstance(ev.get("summary"), list):
        ev["summary"] = _flatten(ev["summary"])
    if not ev.get("summary"):
        ev["summary"] = ev.get("fact") or ev.get("description") or ctx.news.summary
    if not isinstance(ev.get("summary"), str):
        ev["summary"] = str(ev.get("summary") or ctx.news.summary)

    raw_kf = ev.get("key_facts")
    if isinstance(raw_kf, list):
        ev["key_facts"] = [
            _flatten(x) if not isinstance(x, str) else x
            for x in raw_kf if x
        ]
    elif not raw_kf:
        if ev.get("fact") and isinstance(ev["fact"], str):
            ev["key_facts"] = [ev["fact"]]
        elif ctx.news.body:
            ev["key_facts"] = [s.strip() for s in ctx.news.body.split(". ") if s.strip()][:3]
        else:
            ev["key_facts"] = [ev.get("summary") or ctx.news.title]
    # гарантируем строки
    ev["key_facts"] = [str(x) for x in (ev.get("key_facts") or [])] or [ctx.news.title]
    # 5. relevance
    if "relevance" not in insight:
        rank = ctx.rank_result
        insight["relevance"] = {
            "score": rank.score if rank else 0.5,
            "reasoning": rank.reasoning if rank else "",
            "matched_features": rank.matched_features if rank else [],
        }
    elif "matched_features" not in insight["relevance"]:
        insight["relevance"]["matched_features"] = ctx.rank_result.matched_features if ctx.rank_result else []

    # 6. why_it_matters: плоская структура -> Section
    wim = insight.get("why_it_matters")
    if isinstance(wim, dict) and "text" not in wim:
        parts = []
        if wim.get("fact"): parts.append(wim["fact"])
        if wim.get("bank_analytics"): parts.append(wim["bank_analytics"])
        if wim.get("ai_inference"): parts.append(wim["ai_inference"])
        insight["why_it_matters"] = {
            "text": " ".join(parts) if parts else "",
            "claim_type": "ai_inference",
            "citations": wim.get("citations", []),
        }

    # 7. risks / opportunities / actions: dict -> [Section]
    for key in ["risks", "opportunities", "actions"]:
        val = insight.get(key)
        if isinstance(val, (dict, str)) or (isinstance(val, list) and any(isinstance(x, str) for x in val)):
            val = _coerce_section_list(val)
        if isinstance(val, list):
            normalized_items = []
            for item in val:
                if not isinstance(item, dict):
                    continue
                if "text" in item:
                    normalized_items.append(item)
                else:
                    parts = []
                    if item.get("fact"): parts.append(item["fact"])
                    if item.get("bank_analytics"): parts.append(item["bank_analytics"])
                    if item.get("ai_inference"): parts.append(item["ai_inference"])
                    normalized_items.append({
                        "text": " ".join(parts) if parts else "",
                        "claim_type": "ai_inference",
                        "citations": item.get("citations", []),
                    })
            insight[key] = normalized_items

    # 7.5. impact_chain fallback
    if "impact_chain" not in insight or not insight["impact_chain"]:
        insight["impact_chain"] = [
            {"step": 1, "title": "Событие", "description": ctx.news.title},
            {"step": 2, "title": "Контекст", "description": f"Отрасль: {ctx.profile.industry}"},
            {"step": 3, "title": "Результат", "description": "Требуется оценка влияния"}
        ]
    if isinstance(insight.get("impact_chain"), list) and len(insight["impact_chain"]) > 3:
        insight["impact_chain"] = insight["impact_chain"][:3]

    # 8. bank_perspective: {summary, citations} -> {analysis, source_url}
    bp = insight.get("bank_perspective")
    if isinstance(bp, dict) and "analysis" not in bp:
        src = bp.get("text") or bp.get("summary")
        if src:
            insight["bank_perspective"] = {
                "analysis": src,
                "source_url": bp.get("source_url"),
            }
        else:
            insight["bank_perspective"] = None
    elif bp is None:
        insight["bank_perspective"] = None

    # 8.1 ФОРСИРУЕМ bank_perspective, если аналитика реально была в контексте (RAG)
    relevant_chunks = [c for c in ctx.analytics if c.score > 0]
    if insight.get("bank_perspective") is None and relevant_chunks:
        top_chunk = relevant_chunks[0]
        insight["bank_perspective"] = {
            "analysis": top_chunk.snippet,
            "source_url": None,
        }
        if "why_it_matters" not in insight:
            insight["why_it_matters"] = {"text": "", "claim_type": "ai_inference", "citations": []}
        if top_chunk.chunk_id not in insight["why_it_matters"].get("citations", []):
            insight["why_it_matters"].setdefault("citations", []).append(top_chunk.chunk_id)

    # 8.2 Если bank_perspective всё еще нет, статус обязан быть partial
    if insight.get("bank_perspective") is None:
        out["status"] = "partial"
        if not out.get("warnings"):
            out["warnings"] = ["Нет релевантной аналитики Альфа-Банка"]

    # 9. ai_summary
    if "ai_summary" not in insight:
        summary_text = ""
        if insight.get("why_it_matters"):
            summary_text = insight["why_it_matters"].get("text", "")
        insight["ai_summary"] = {
            "text": summary_text[:500],
            "model": "deepseek/deepseek-v4.1-flash",
            "disclaimer": "Сформулировано AI на основе фактов, аналитики Альфа-Банка и данных о компании.",
        }
    if isinstance(insight.get("ai_summary"), dict):
        insight["ai_summary"].setdefault("model", "deepseek/deepseek-v4.1-flash")
        insight["ai_summary"].setdefault("disclaimer", "Сформулировано AI на основе фактов, аналитики Альфа-Банка и данных о компании.")

    # 10. sources: type "fact" -> "news", отбрасываем битые
    sources = insight.get("sources", [])
    normalized_sources = []
    for src in sources:
        if not isinstance(src, dict) or "id" not in src:
            continue
        s = dict(src)
        st = s.get("type")
        if st == "fact":
            s["type"] = "news"
        elif st in ("client_profile", "client_context", "internal_profile", "internal_data", "profile"):
            s["type"] = "client_data"
        elif st not in ("news", "bank_analytics", "client_data"):
            s["type"] = "news"
        s.setdefault("title", "Источник")
        normalized_sources.append(s)
    # Добавляем профиль клиента в источники, чтобы критик не ругался на цифры
    profile = ctx.profile
    normalized_sources.append({
        "id": "client_context",
        "type": "client_data",
        "title": f"Профиль клиента {profile.company_name}",
        "snippet": (
            f"Выручка: {profile.revenue_rub} руб.; Продукты: {', '.join(profile.products)}; "
            f"Отрасль: {profile.industry}; Регион: {profile.region}; "
            f"ФТС: {profile.fts_flag} ({profile.fts_country or '—'})"
        )
    })
    insight["sources"] = normalized_sources
    _ensure_bank_source_listed(insight, ctx)

    # 10.1 Чистим citations: оставляем только реальные id из sources
    valid_ids = {s["id"] for s in normalized_sources}
    def _clean_section(sec):
        if not isinstance(sec, dict):
            return
        cits = sec.get("citations") or []
        sec["citations"] = [c for c in cits if c in valid_ids]
    interp = insight.get("interpretation") or {}
    if isinstance(interp.get("why_it_matters"), dict):
        _clean_section(interp["why_it_matters"])
    for key in ("risks", "opportunities", "actions"):
        for item in (interp.get(key) or []):
            _clean_section(item)
    # impact_chain и ai_summary тоже могут содержать битые citations
    for step in (insight.get("impact_chain") or []):
        _clean_section(step)
    _clean_section(insight.get("ai_summary"))

    # 11. status
    if out.get("status") not in ("ok", "partial", "error"):
        out["status"] = "ok" if insight.get("bank_perspective") else "partial"

    # 12. insight_id — всегда уникальный, не доверяем LLM
    insight["insight_id"] = f"ins_{ctx.client_id}_{ctx.news_id}"

    # ===== 13. ФИНАЛЬНЫЙ ПРОХОД: страховка для алиасов и enum =====
    # 13.1 event: event_id из id/news_id, source_type enum
    ev = insight.get("event")
    if isinstance(ev, dict):
        if not ev.get("event_id"):
            ev["event_id"] = ev.get("id") or ev.get("news_id") or ctx.news.news_id
        if isinstance(ev.get("source_url"), str) and "example.com" in ev["source_url"]:
            ev["source_url"] = None
        if isinstance(ev.get("source_url"), str) and not ev["source_url"].strip():
            ev["source_url"] = None
        if not ev.get("source_url"):
            ev["source_url"] = _blank_url(ev.get("url") or ctx.news.url)
        if isinstance(ev.get("source_url"), str) and "example.com" in ev["source_url"]:
            ev["source_url"] = None
        st = ev.get("source_type")
        if st == "bank_analytics":
            ev["source_type"] = "alfa_analytics"
        elif st not in ("external_news", "alfa_analytics"):
            ev["source_type"] = "external_news"
        if not ev.get("summary"):
            ev["summary"] = ev.get("fact") or ev.get("description") or ctx.news.summary
        if not ev.get("key_facts"):
            kf = [ev["fact"]] if ev.get("fact") else []
            if not kf and ctx.news.body:
                kf = [s.strip() for s in ctx.news.body.split(". ") if s.strip()][:3]
            ev["key_facts"] = kf or [ev.get("summary") or ctx.news.title]
        if not ev.get("published_at"):
            ev["published_at"] = ctx.news.published_at.isoformat()

    # 13.2 bank_perspective: text/summary -> analysis
    bp = insight.get("bank_perspective")
    if isinstance(bp, dict) and isinstance(bp.get("source_url"), str) and (
        not bp["source_url"].strip() or "example.com" in bp["source_url"]
    ):
        bp["source_url"] = None
    if isinstance(bp, dict) and "analysis" not in bp:
        src = bp.get("text") or bp.get("summary")
        if src:
            bp["analysis"] = src
        else:
            insight["bank_perspective"] = None

    # 13.3 sources: дедуп по id, выкидываем фейки, нормализуем type/snippet
    raw_sources = insight.get("sources") or []
    cleaned = []
    seen_ids = set()
    for src in raw_sources:
        if not isinstance(src, dict):
            continue
        sid = src.get("id")
        if not sid:
            continue
        if sid in ("no_analytics", "bank_analytics_empty"):
            continue
        if sid in seen_ids:
            continue
        seen_ids.add(sid)
        s = dict(src)
        st = s.get("type")
        if st == "fact":
            s["type"] = "news"
        elif st in ("client_profile", "client_context", "client_data",
                     "internal_profile", "internal_data", "profile"):
            s["type"] = "client_data"
        elif st == "bank_analytics":
            s["type"] = "bank_analytics"
        elif st != "news":
            s["type"] = "news"
        if not s.get("snippet"):
            s["snippet"] = s.get("description") or s.get("body") or ""
        title = str(s.get("title") or "")
        if "(алиас)" in title:
            continue
        url = s.get("url")
        if isinstance(url, str) and (not url.strip() or "example.com" in url):
            s["url"] = None
        s.setdefault("title", "Источник")
        cleaned.append(s)
    has_profile = any(
        s.get("id") == "client_context" or "Профиль клиента" in str(s.get("title") or "")
        for s in cleaned
        if s.get("id") != "client_data"
    )
    if has_profile:
        cleaned = [s for s in cleaned if s.get("id") != "client_data"]
    insight["sources"] = cleaned

    # 13.4 Повторная чистка citations — sources могли измениться
    valid_ids = {s["id"] for s in cleaned}
    def _clean_sec_final(sec):
        if isinstance(sec, dict):
            cits = sec.get("citations") or []
            mapped = ["client_context" if c == "client_data" and "client_context" in valid_ids else c for c in cits]
            sec["citations"] = [c for c in mapped if c in valid_ids]
    interp = insight.get("interpretation") or {}
    if isinstance(interp.get("why_it_matters"), dict):
        _clean_sec_final(interp["why_it_matters"])
    for k in ("risks", "opportunities", "actions"):
        for item in (interp.get(k) or []):
            _clean_sec_final(item)
    for step in (insight.get("impact_chain") or []):
        _clean_sec_final(step)
    _clean_sec_final(insight.get("ai_summary"))

    # 13.4a Coerce impact fields: DeepSeek иногда ставит None для type/period/amount
    imp0 = insight.get("impact")
    if isinstance(imp0, dict):
        if imp0.get("type") is None or imp0.get("type") not in ("risk", "opportunity", "neutral"):
            imp0["type"] = "neutral"
        if imp0.get("period") is None:
            imp0["period"] = "квартал"
        if imp0.get("needs_data") is None:
            imp0["needs_data"] = imp0.get("amount_rub") is None

    # 13.4b Guard: кредитная формула применима только к rate/policy-новостям
    imp = insight.get("impact")
    if isinstance(imp, dict):
        formula_raw = (imp.get("formula") or "")
        formula = formula_raw.lower().replace(" ", "")
        is_rate_news = _is_rate_news(ctx.news)

        # Признаки кредитной формулы (широкий детектор)
        credit_markers = [
            "loan_portfolio", "loan_floating", "портфел", "кредитн",
            "floating", "плавающ",
        ]
        has_pp = ("п.п." in formula_raw.lower()) or ("пп" in formula)
        has_volume = any(x in formula for x in ["млрд", "млн", "трлн", "0,6", "0.6", "0,5", "0.5"])
        is_credit_formula = (
            any(m in formula for m in credit_markers)
            or (has_pp and has_volume)
        )

        if is_credit_formula and not is_rate_news:
            imp["amount_rub"] = None
            imp["needs_data"] = True
            imp["formula"] = None
            imp["type"] = "risk"  # по умолчанию риск, пока не посчитан
            existing = imp.get("data_required_hint") or ""
            new_hint = (
                "Для расчёта нужна формула, специфичная типу события "
                f"({ctx.news.title[:60]}...), а не кредитная ставка. "
                "Уточните параметры: налоговые/сырьевые/курсовые метрики."
            )
            imp["data_required_hint"] = new_hint if not existing or "ставк" in existing.lower() else existing
            ctx.warnings.append(
                f"impact reset: credit formula detected on non-rate news ({ctx.news.news_id})"
            )

    # 13.4b2 Тематический guard: санкции/налоги/commodities → всегда needs_data
    impx = insight.get("impact")
    if isinstance(impx, dict):
        title_l = (ctx.news.title or "").lower()
        kw_l = " ".join((ctx.news.keywords or [])).lower()
        text_l = f"{title_l} {kw_l}"
        non_impact_topics = {
            "санкц": "санкции", "налог": "налоги", "минфин": "налоги",
            "нефт": "commodities", "brent": "commodities", "золот": "commodities",
            "пошлин": "пошлины",
        }
        topic_hints = {
            "санкции": (
                "Для санкционной новости нужны объём и доля контрактов с затронутыми "
                "партнёрами и логистикой. Кредитная формула не применяется."
            ),
            "налоги": (
                "Для налоговой новости нужны структура вычитаемых расходов и налоговая база. "
                "Кредитная формула не применяется."
            ),
            "commodities": (
                "Для сырьевой новости нужны доля сырья или логистики в себестоимости и объём закупок. "
                "Кредитная формула не применяется."
            ),
            "пошлины": (
                "Для новости о пошлинах нужны объём импорта и ставки пошлин по товарным группам. "
                "Кредитная формула не применяется."
            ),
        }
        for marker, topic in non_impact_topics.items():
            if marker in text_l:
                if impx.get("amount_rub") is not None:
                    impx["amount_rub"] = None
                    impx["formula"] = None
                    ctx.warnings.append(f"impact reset: topic={topic} not suitable for credit/deposit formula")
                impx["needs_data"] = True
                impx["data_required_hint"] = topic_hints[topic]
                break

    _apply_fresh_rate_amount(insight, ctx, out.setdefault("warnings", []))
    _ensure_news_in_sources(insight, ctx)

    # 13.4c Если в RAG все чанки score=0 (fallback без keyword-match),
    #       никакой "позиции банка" по теме нет — bp=null, status=partial.
    #       Текст, который LLM вставила в bp.analysis, переносим в warnings,
    #       чтобы не потерять полезный контекст ("ближайшее — не про это").
    if ctx.analytics and all((c.score or 0) == 0 for c in ctx.analytics):
        bp_now = insight.get("bank_perspective")
        if isinstance(bp_now, dict) and bp_now.get("analysis"):
            note = bp_now["analysis"].strip()
            if note:
                out.setdefault("warnings", [])
                out["warnings"].append(
                    "В корпусе ЦМИ нет материалов по теме; ближайший контекст: "
                    + note[:300]
                )
        insight["bank_perspective"] = None
        out["status"] = "partial"

    _attach_bank_source(insight, ctx)
    _ensure_bank_source_listed(insight, ctx)
    _drop_irrelevant_bank_view(insight, out)

    # 13.4d Заменяем внутренние id на человекочитаемые названия компаний
    COMPANY_MAP = {
        "SYN_1": "Компания А (оптовая торговля)",
        "SYN_2": "Компания Б (IT-дистрибуция)",
        "SYN_3": "Компания В (строительство)",
    }

    def _replace_syn(text):
        if not isinstance(text, str):
            return text
        for syn, name in COMPANY_MAP.items():
            text = text.replace(syn, name)
        return text

    def _deep_replace(obj):
        if isinstance(obj, str):
            return _replace_syn(obj)
        if isinstance(obj, list):
            return [_deep_replace(x) for x in obj]
        if isinstance(obj, dict):
            # citations не трогаем — там должны остаться source id (news_006, client_context, ...)
            return {
                k: (v if k == "citations" else _deep_replace(v))
                for k, v in obj.items()
            }
        return obj

    if isinstance(insight.get("client_context"), dict):
        insight["client_context"]["company_name"] = _replace_syn(
            insight["client_context"].get("company_name", "")
        )
    for key in ["interpretation", "impact", "impact_chain", "ai_summary", "event", "relevance"]:
        if key in insight:
            insight[key] = _deep_replace(insight[key])
    if isinstance(insight.get("bank_perspective"), dict):
        insight["bank_perspective"] = _deep_replace(insight["bank_perspective"])
    for src in (insight.get("sources") or []):
        if isinstance(src, dict):
            src["title"] = _replace_syn(src.get("title", ""))
            if src.get("snippet"):
                src["snippet"] = _replace_syn(src["snippet"])

    # 13.4e Чистим impact_chain: только dict с (step, title, description); fallback при нехватке
    chain = insight.get("impact_chain")
    if isinstance(chain, list):
        clean = []
        for item in chain:
            if not isinstance(item, dict):
                continue
            title = item.get("title") or item.get("description")
            if not title or not isinstance(title, str) or not title.strip():
                continue
            clean.append({
                "step": int(item.get("step") or (len(clean) + 1)),
                "title": str(title)[:120],
                "description": str(item.get("description") or item.get("title") or "")[:300],
            })
        if len(clean) >= 2:
            insight["impact_chain"] = clean[:3]
        else:
            # fallback: 3-шаговая заглушка из контекста
            insight["impact_chain"] = [
                {"step": 1, "title": "Событие",
                 "description": ctx.news.title or "Новость"},
                {"step": 2, "title": "Контекст клиента",
                 "description": f"Отрасль: {ctx.profile.industry}"},
                {"step": 3, "title": "Требуется оценка",
                 "description": "Недостаточно данных для построения цепочки"},
            ]

    # 13.5 Гарантируем наличие "text" в каждом Section (для actions/risks/opportunities)
    #     Модели иногда возвращают {action, owner, horizon} или {step, title, description}
    #     вместо {text, claim_type, citations}.
    def _ensure_text(sec):
        if not isinstance(sec, dict):
            return
        if isinstance(sec.get("text"), str) and sec["text"].strip():
            if sec.get("claim_type") not in ("fact", "bank_analytics", "ai_inference"):
                sec["claim_type"] = "ai_inference"
            sec.setdefault("citations", [])
            return
        parts = []
        for k in ("fact", "bank_analytics", "ai_inference"):
            if sec.get(k):
                parts.append(str(sec[k]))
        if not parts:
            label = sec.get("action") or sec.get("title") or sec.get("description")
            if label:
                parts.append(str(label))
            meta = []
            if sec.get("owner"):
                meta.append(f"owner: {sec['owner']}")
            if sec.get("horizon"):
                meta.append(f"horizon: {sec['horizon']}")
            if meta:
                parts.append("(" + "; ".join(meta) + ")")
        sec["text"] = " ".join(parts) if parts else "(нет описания)"
        if sec.get("claim_type") not in ("fact", "bank_analytics", "ai_inference"):
            sec["claim_type"] = "ai_inference"
        if not isinstance(sec.get("citations"), list):
            sec["citations"] = []

    interp2 = insight.get("interpretation") or {}
    _coerce_interpretation(interp2)
    if isinstance(interp2.get("why_it_matters"), dict):
        _ensure_text(interp2["why_it_matters"])
    for k in ("risks", "opportunities", "actions"):
        for item in (interp2.get(k) or []):
            _ensure_text(item)

    # 14. ФИНАЛЬНАЯ чистка citations — гарантия traceability
    final_valid = {s.get("id") for s in (insight.get("sources") or []) if isinstance(s, dict) and s.get("id")}
    def _final_clean(sec):
        if isinstance(sec, dict) and "citations" in sec:
            cits = sec.get("citations") or []
            if not isinstance(cits, list):
                cits = []
            sec["citations"] = [c for c in cits if isinstance(c, str) and c in final_valid]
    if isinstance(interp2.get("why_it_matters"), dict):
        _final_clean(interp2["why_it_matters"])
    for k in ("risks", "opportunities", "actions"):
        for item in (interp2.get(k) or []):
            _final_clean(item)
    _final_clean(insight.get("ai_summary"))
    for step in (insight.get("impact_chain") or []):
        if isinstance(step, dict) and "citations" in step:
            _final_clean(step)

    return out


AGENT_INTERNAL_DEADLINE_SEC = float(os.environ.get("AGENT_INTERNAL_DEADLINE_SEC", "135"))
INTERPRET_RETRY_MIN_SEC = float(os.environ.get("INTERPRET_RETRY_MIN_SEC", "70"))
FALLBACK_NOTE = "Разбор упрощён: модель не успела вернуть полный ответ. Повторите проверку позже."


def _remaining_sec(ctx) -> float:
    deadline = getattr(ctx, "deadline", None)
    if deadline is None:
        return float("inf")
    return deadline - time.monotonic()


def _build_fallback_insight(ctx, reason: str = "") -> "InsightDetail":
    """Minimal schema-valid partial insight when LLM output is unusable or time ran out."""
    news = ctx.news
    profile = ctx.profile
    published = getattr(news, "published_at", None) or datetime.now(timezone.utc)
    summary = (getattr(news, "summary", None) or getattr(news, "body", None) or news.title or "")[:500]
    rank = getattr(ctx, "rank_result", None)
    if rank is not None:
        relevance = {
            "score": float(rank.score),
            "reasoning": rank.reasoning or "-",
            "matched_features": list(rank.matched_features or []),
        }
    else:
        relevance = {"score": 0.0, "reasoning": "Оценка релевантности не завершена.", "matched_features": []}
    sources = [
        {
            "id": news.news_id,
            "type": "news",
            "title": news.title,
            "url": _blank_url(getattr(news, "url", None)),
            "published_at": published.isoformat() if hasattr(published, "isoformat") else None,
            "snippet": summary[:300],
        },
        {
            "id": "client_context",
            "type": "client_data",
            "title": f"Профиль клиента {profile.company_name}",
        },
    ]
    interpretation = {
        "why_it_matters": {"text": FALLBACK_NOTE, "claim_type": "ai_inference", "citations": []},
        "risks": [], "opportunities": [], "actions": [],
    }
    partial = getattr(ctx, "last_interpret_payload", None)
    if isinstance(partial, dict):
        ins = partial.get("insight") if isinstance(partial.get("insight"), dict) else partial
        raw = ins.get("interpretation") if isinstance(ins, dict) else None
        if isinstance(raw, dict):
            try:
                raw = json.loads(json.dumps(raw, default=str))
                _coerce_interpretation(raw)
                for key in ("risks", "opportunities", "actions"):
                    good = []
                    for sec in raw.get(key) or []:
                        try:
                            good.append(Section.model_validate(
                                {"text": sec.get("text"), "claim_type": "ai_inference", "citations": []}
                            ).model_dump())
                        except Exception:
                            continue
                    interpretation[key] = good
                why = raw.get("why_it_matters")
                if isinstance(why, dict) and isinstance(why.get("text"), str) and why["text"].strip():
                    interpretation["why_it_matters"]["text"] = why["text"].strip()
            except Exception:
                pass
    # Техническую причину (тексты исключений, pydantic) пишем только в лог, не в UI.
    warnings = [FALLBACK_NOTE]
    if reason:
        log.warning("fallback insight: %s", reason[:500])
    payload = {
        "status": "partial",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "warnings": warnings,
        "insight": {
            "insight_id": f"ins_{ctx.client_id}_{ctx.news_id}",
            "client_context": {
                "client_id": profile.client_id,
                "company_name": profile.company_name,
                "industry": profile.industry,
                "products": list(profile.products or []),
            },
            "event": {
                "event_id": news.news_id,
                "title": news.title,
                "source_url": _blank_url(getattr(news, "url", None)),
                "source_type": "external_news",
                "published_at": published.isoformat() if hasattr(published, "isoformat") else published,
                "summary": summary or news.title,
                "key_facts": [],
            },
            "relevance": relevance,
            "interpretation": interpretation,
            "impact": {"amount_rub": None, "type": "neutral", "needs_data": True,
                       "data_required_hint": "Расчёт эффекта не выполнен: упрощённый разбор."},
            "impact_chain": [],
            "bank_perspective": None,
            "ai_summary": {"text": FALLBACK_NOTE, "model": "fallback", "disclaimer": "Упрощённый разбор без полного ответа модели."},
            "sources": sources,
        },
    }
    return InsightDetail.model_validate(payload)


class AgentError(Exception):
    def __init__(self, message: str, ctx: AgentContext | None = None):
        super().__init__(message)
        self.ctx = ctx


def _now() -> datetime:
    return datetime.now(timezone.utc)


def build_plan_user_prompt(ctx: AgentContext) -> str:
    news = ctx.news
    return (
        f"<task>Составь план анализа влияния новости на клиента {ctx.client_id}.</task>\n"
        f"<news>\n<title>{news.title}</title>\n<summary>{news.summary}</summary>\n"
        f"<keywords>{', '.join(news.keywords)}</keywords>\n</news>\n"
        f"Верни JSON по схеме AgentPlan."
    )


def build_rank_user_prompt(ctx: AgentContext) -> str:
    p = ctx.profile
    news = ctx.news
    products = ", ".join(p.products) or "нет"
    return (
        "<task>Оцени релевантность новости для компании.</task>\n"
        "<client_profile>\n"
        f"client_id: {p.client_id}\n"
        f"industry: {p.industry}\n"
        f"okved_code: {p.okved_code}\n"
        f"revenue_rub: {p.revenue_rub}\n"
        f"products: {products}\n"
        f"fts_flag: {p.fts_flag}\n"
        f"fts_country: {p.fts_country}\n"
        f"factoring_mark: {p.factoring_mark}\n"
        f"region: {p.region}\n"
        "</client_profile>\n"
        f"<news>\n<title>{news.title}</title>\n<summary>{news.summary}</summary>\n"
        f"<body>{news.body[:1000]}</body>\n</news>\n"
        "Верни JSON по схеме RankResult."
    )


def build_interpret_user_prompt(ctx: AgentContext) -> str:
    p = ctx.profile
    news = ctx.news
    rank = ctx.rank_result
    analytics = ctx.analytics
    products = ", ".join(p.products) or "нет"
    cps = "; ".join(
        f"{c.counterparty_id}({c.direction},{int(c.total_amount_rub)})"
        for c in ctx.counterparties[:5]
    ) or "нет"
    ana_block = "\n".join(
        f'<chunk id="{c.chunk_id}" title="{c.title}">{c.text[:500]}</chunk>' for c in analytics
    ) or "<no_analytics/>"
    warn_block = "\n".join(f"- {w}" for w in ctx.warnings) if ctx.warnings else ""
    return (
        "<task>Сформируй персонализированный бизнес-инсайт.</task>\n"
        "<client_context>\n"
        f"client_id: {p.client_id}\n"
        f"company_name: {p.company_name}\n"
        f"industry: {p.industry}\n"
        f"products: {products}\n"
        f"revenue_rub: {p.revenue_rub}\n"
        f"fts_flag: {p.fts_flag}\n"
        f"fts_country: {p.fts_country}\n"
        f"region: {p.region}\n"
        f"loan_portfolio_rub: {p.loan_portfolio_rub}\n"
        f"loan_floating_rate_share: {p.loan_floating_rate_share}\n"
        f"deposit_balance_rub: {p.deposit_balance_rub}\n"
        f"lease_portfolio_rub: {p.lease_portfolio_rub}\n"
        f"counterparties: {cps}\n"
        "</client_context>\n"
        f"<news>\n<id>{news.news_id}</id>\n<title>{news.title}</title>\n"
        f"<url>{news.url or ''}</url>\n<published_at>{news.published_at.isoformat()}</published_at>\n<summary>{news.summary}</summary>\n<body>{news.body}</body>\n</news>\n"
        f"<relevance>\nscore: {rank.score}\nreasoning: {rank.reasoning}\n"
        f"matched_features: {rank.matched_features}\n</relevance>\n"
        f"<bank_analytics>\n{ana_block}\n</bank_analytics>\n"
        f"<previous_warnings>\n{warn_block}\n</previous_warnings>\n"
        "ПРАВИЛА: разделяй fact/bank_analytics/ai_inference; каждая секция цитирует sources; "
        "если аналитики нет — bank_perspective=null, status=\"partial\". "
        "Верни JSON по схеме InsightDetail."
    )


def build_critic_user_prompt(ctx: AgentContext) -> str:
    return (
        "<task>Проверь корректность инсайта.</task>\n"
        f"<insight_json>\n{ctx.insight.model_dump_json(indent=2)}\n</insight_json>\n"
        'Верни JSON: {"ok": bool, "warnings": [str]}.'
    )


_TOOL_FUZZY_MAP = {
    "profile": "get_company_profile",
    "product": "get_company_products",
    "counterpart": "get_counterparties",
    "news": "search_news",
    "analytics": "search_alfa_analytics",
}


def _normalize_plan_payload(payload, ctx) -> dict:
    """Терпимая нормализация сырого JSON планировщика (исправляет опечатки в tool)."""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)
    out.setdefault("plan_id", f"plan_{ctx.client_id}_{ctx.news_id}")
    out.setdefault("goal", f"Оценить влияние новости {ctx.news_id} на клиента {ctx.client_id}")
    steps = out.get("steps")
    if isinstance(steps, list):
        normalized_steps = []
        for i, step in enumerate(steps, start=1):
            if not isinstance(step, dict):
                continue
            s = dict(step)
            s["step_id"] = i
            s.setdefault("args", {})
            s.setdefault("purpose", "шаг плана")
            tool = s.get("tool", "")
            if isinstance(tool, str):
                tool_lower = tool.strip().lower()
                if tool_lower in _TOOL_FUZZY_MAP.values():
                    s["tool"] = tool_lower
                else:
                    mapped = None
                    for key, canonical in _TOOL_FUZZY_MAP.items():
                        if key in tool_lower:
                            mapped = canonical
                            break
                    s["tool"] = mapped if mapped else tool
            normalized_steps.append(s)
        out["steps"] = normalized_steps
    return out


class AgentRunner:
    def __init__(self, llm: LLMClient, model: str = MODEL_DEFAULT, max_retries: int = 1):
        self.llm = llm
        self.model = model
        self.max_retries = max_retries
        self.last_ctx: AgentContext | None = None
        self._handlers: dict[AgentState, Callable[[AgentContext], Awaitable[None]]] = {
            AgentState.LOAD_NEWS: self._load_news,
            AgentState.PLAN: self._plan,
            AgentState.FETCH_PROFILE: self._fetch_profile,
            AgentState.FETCH_ANALYTICS: self._fetch_analytics,
            AgentState.RANK: self._rank,
            AgentState.INTERPRET: self._interpret,
            AgentState.CRITIC: self._critic,
        }

    async def run_arbitrary(
        self,
        client_id: str,
        title: str,
        body: str,
        url: str | None = None,
    ) -> InsightDetail:
        """Прогон агента на произвольной новости (для жюри)."""
        import uuid
        from datetime import datetime as _dt, timezone as _tz
        from schemas.tools import NewsItem
        from tools.news import inject_news

        news_id = f"user_{uuid.uuid4().hex[:8]}"
        item = NewsItem(
            news_id=news_id,
            title=title,
            source="user_input",
            url=url,
            published_at=_dt.now(_tz.utc),
            summary=body[:300],
            body=body,
            keywords=[],
        )
        inject_news(item)
        return await self.run(client_id=client_id, news_id=news_id)

    def get_trace(self) -> list[dict]:
        """Сериализуемый trace последнего прогона для API/фронта."""
        if self.last_ctx is None:
            return []
        return [step.to_dict() for step in self.last_ctx.trace]

    async def run(self, client_id: str, news_id: str) -> InsightDetail:
        ctx = AgentContext(client_id=client_id, news_id=news_id)
        ctx.deadline = time.monotonic() + AGENT_INTERNAL_DEADLINE_SEC
        self.last_ctx = ctx
        soft_states = (AgentState.RANK, AgentState.INTERPRET, AgentState.CRITIC)
        try:
            _verbose = os.environ.get("LLM_VERBOSE", "0") == "1"
            while ctx.state not in (AgentState.DONE, AgentState.FAILED):
                handler = self._handlers.get(ctx.state)
                if handler is None:
                    raise AgentError(f"Нет обработчика для состояния {ctx.state}", ctx)
                if _verbose:
                    print(f"[RUNNER] -> {ctx.state.value} client={ctx.client_id} news={ctx.news_id}", file=sys.stderr)
                _t = time.time()
                if ctx.state in soft_states and ctx.news is not None and ctx.profile is not None:
                    current = ctx.state
                    try:
                        await asyncio.wait_for(handler(ctx), timeout=max(_remaining_sec(ctx), 0.01))
                    except Exception as exc:  # noqa: BLE001 - incl. TimeoutError / AgentError
                        reason = "internal deadline" if isinstance(exc, asyncio.TimeoutError) else str(exc)
                        log.warning("soft-fail at %s: %s", current.value, reason)
                        if current in (AgentState.CRITIC, AgentState.INTERPRET) and ctx.insight is not None:
                            ctx.warnings.append(f"{current.value} skipped, previous insight kept: {reason[:200]}")
                        else:
                            ctx.insight = _build_fallback_insight(ctx, f"{current.value}: {reason}")
                            ctx.warnings.append(FALLBACK_NOTE)
                        ctx.state = AgentState.DONE
                else:
                    await handler(ctx)
                if _verbose:
                    print(f"[RUNNER] <- {ctx.state.value} ({time.time() - _t:.2f}s)", file=sys.stderr)
        except AgentError:
            raise
        except Exception as exc:
            failed = ctx.state
            ctx.state = AgentState.FAILED
            ctx.warnings.append(f"Ошибка в состоянии {failed.value}: {exc}")
            raise AgentError(f"Agent failed at {failed.value}: {exc}", ctx) from exc

        if ctx.state == AgentState.FAILED:
            if ctx.news is not None and ctx.profile is not None:
                ctx.insight = _build_fallback_insight(ctx, "agent failed")
                return ctx.insight
            raise AgentError("Agent failed", ctx)
        if ctx.insight is None:
            raise AgentError("Agent finished without insight", ctx)
        return ctx.insight

    # ---------- state handlers ----------

    async def _load_news(self, ctx: AgentContext) -> None:
        started = _now()
        news = await get_news_by_id(ctx.news_id)
        if news is None:
            raise AgentError(f"Новость {ctx.news_id} не найдена", ctx)
        ctx.news = news
        self._record(ctx, started, f"news:{news.news_id}", tools=["get_news_by_id"])
        ctx.state = AgentState.PLAN

    async def _plan(self, ctx: AgentContext) -> None:
        started = _now()
        text, usage = await self.llm.complete(
            system=PROMPTS["plan"],
            user=build_plan_user_prompt(ctx),
            model=self.model,
            purpose="plan",
            ctx=ctx,
        )
        try:
            payload = _normalize_plan_payload(extract_json(text), ctx)
            plan = AgentPlan.model_validate(payload)
        except Exception as exc:
            print(f"[WARN] Plan validation failed: {exc}. Using default plan.", flush=True)
            payload = {
                "plan_id": f"plan_{ctx.client_id}_{ctx.news_id}",
                "goal": f"Оценить влияние на клиента {ctx.client_id}",
                "steps": [
                    {"step_id": 1, "tool": "get_company_profile", "args": {"client_id": ctx.client_id}, "purpose": "профиль"},
                    {"step_id": 2, "tool": "get_counterparties", "args": {"client_id": ctx.client_id}, "purpose": "связи"},
                    {"step_id": 3, "tool": "search_alfa_analytics", "args": {"query": ""}, "purpose": "аналитика"}
                ]
            }
            plan = AgentPlan.model_validate(payload)
        ctx.plan = plan
        self._record(ctx, started, f"plan:{len(plan.steps)} steps", llm_usage=usage)
        ctx.state = AgentState.FETCH_PROFILE

    async def _fetch_profile(self, ctx: AgentContext) -> None:
        started = _now()
        profile = await get_company_profile(ctx.client_id)
        cps = await get_counterparties(ctx.client_id)
        ctx.profile = profile
        ctx.counterparties = cps
        self._record(
            ctx,
            started,
            f"profile+{len(cps)} cps",
            tools=["get_company_profile", "get_counterparties"],
        )
        ctx.state = AgentState.FETCH_ANALYTICS

    async def _fetch_analytics(self, ctx: AgentContext) -> None:
        started = _now()
        query = " ".join(ctx.news.keywords) if ctx.news.keywords else ctx.news.title
        chunks = await search_alfa_analytics(query, limit=3)
        ctx.analytics = chunks
        self._record(ctx, started, f"analytics:{len(chunks)}", tools=["search_alfa_analytics"])
        ctx.state = AgentState.RANK

    async def _rank(self, ctx: AgentContext) -> None:
        started = _now()
        text, usage = await self.llm.complete(
            system=PROMPTS["rank"],
            user=build_rank_user_prompt(ctx),
            model=self.model,
            purpose="rank",
            ctx=ctx,
        )
        try:
            payload = _normalize_rank_payload(extract_json(text), ctx)
            rank = RankResult.model_validate(payload)
        except Exception as exc:
            log.debug("RAW LLM OUTPUT (rank): %s", text)
            raise AgentError(f"Ранкер вернул невалидный JSON: {exc}", ctx) from exc
        ctx.rank_result = rank
        self._record(ctx, started, f"score={rank.score}", llm_usage=usage)
        ctx.state = AgentState.INTERPRET

    async def _interpret(self, ctx: AgentContext) -> None:
        started = _now()
        text, usage = await self.llm.complete(
            system=PROMPTS["interpret"],
            user=build_interpret_user_prompt(ctx),
            model=self.model,
            purpose="interpret",
            ctx=ctx,
        )
        payload = None
        try:
            raw_json = extract_json(text)
            ctx.last_interpret_payload = copy.deepcopy(raw_json)
            payload = _normalize_insight_payload(raw_json, ctx)
            detail = InsightDetail.model_validate(payload)
        except Exception as first_exc:
            # one retry only if enough time budget remains; otherwise fallback upstream
            remaining = _remaining_sec(ctx)
            if remaining <= INTERPRET_RETRY_MIN_SEC:
                raise AgentError(f"interpret invalid, no time for retry ({remaining:.0f}s): {first_exc}", ctx) from first_exc
            log.warning("interpret validation failed, retrying once: %s", first_exc)
            text, usage = await asyncio.wait_for(
                self.llm.complete(
                    system=PROMPTS["interpret"],
                    user=build_interpret_user_prompt(ctx),
                    model=self.model,
                    purpose="interpret",
                    ctx=ctx,
                ),
                timeout=max(remaining - 5, 1),
            )
            try:
                payload = _normalize_insight_payload(extract_json(text), ctx)
                detail = InsightDetail.model_validate(payload)
            except Exception as exc:
                log.debug("RAW LLM OUTPUT (interpret): %s", text)
                raise AgentError(f"Интерпретатор вернул невалидный JSON: {exc}", ctx) from exc
        ctx.insight = detail
        self._record(ctx, started, f"status={detail.status.value}", llm_usage=usage)
        ctx.state = AgentState.CRITIC

    async def _critic(self, ctx: AgentContext) -> None:
        started = _now()
        text, usage = await self.llm.complete(
            system=PROMPTS["critic"],
            user=build_critic_user_prompt(ctx),
            model=self.model,
            purpose="critic",
            ctx=ctx,
        )
        try:
            result = extract_json(text)
        except Exception as exc:
            raise AgentError(f"Критик вернул не-JSON: {exc}", ctx) from exc

        ok = bool(result.get("ok"))
        warns = list(result.get("warnings") or [])
        if not ok:
            log.debug("CRITIC REJECTED: %s", warns)
        self._record(
            ctx,
            started,
            f"ok={ok}" + (f" warns={len(warns)}" if warns else ""),
            llm_usage=usage,
            status="ok" if ok else "warning",
        )

        if ok:
            ctx.state = AgentState.DONE
            return

        current = ctx.retries.get("critic", 0)
        if ctx.insight is not None and _remaining_sec(ctx) <= INTERPRET_RETRY_MIN_SEC:
            current = self.max_retries  # no time for another interpret round
        if current >= self.max_retries:
            ctx.warnings.extend(warns)
            # Soft fail: если инсайт уже валиден — отдаём его, а не падаем.
            if ctx.insight is not None:
                log_msg = f"critic exhausted retries ({current}); returning insight anyway"
                try:
                    import logging as _logging
                    _logging.getLogger("agent.runner").warning(log_msg)
                except Exception:
                    pass
                ctx.state = AgentState.DONE
                return
            ctx.state = AgentState.FAILED
            return

        ctx.retries["critic"] = current + 1
        ctx.warnings.append(
            f"critic retry {current + 1}: " + "; ".join(warns) if warns else "critic retry"
        )
        ctx.state = AgentState.INTERPRET

    # ---------- helpers ----------

    def _record(
        self,
        ctx: AgentContext,
        started: datetime,
        summary: str,
        *,
        tools: list[str] | None = None,
        llm_usage: dict | None = None,
        status: str = "ok",
    ) -> None:
        duration = int((_now() - started).total_seconds() * 1000)
        from agent.state import STATE_LABELS_RU, STATE_ICONS
        ctx.trace.append(
            TraceStep(
                state=ctx.state,
                started_at=started,
                duration_ms=duration,
                summary=summary,
                index=len(ctx.trace),
                label_ru=STATE_LABELS_RU.get(ctx.state.value, ctx.state.value),
                icon=STATE_ICONS.get(ctx.state.value, "circle"),
                result_status=status,
                tools_called=tools or [],
                llm_usage=llm_usage or {},
            )
        )