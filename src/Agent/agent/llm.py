from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from agent.state import AgentContext


class LLMClient:
    """Базовый интерфейс. MockLLMClient — оффлайн; RealLLMClient — позже."""

    async def complete(
        self,
        *,
        system: str,
        user: str,
        model: str,
        purpose: str,
        ctx: "AgentContext",
    ) -> tuple[str, dict]:
        raise NotImplementedError


class MockLLMClient(LLMClient):
    """Детерминированный клиент, возвращающий валидные структуры из контекста."""

    def __init__(self, fail_first_critic: bool = False):
        self.fail_first_critic = fail_first_critic
        self._critic_calls = 0
        self.usage_totals = {"input": 0, "output": 0}

    async def complete(self, *, system, user, model, purpose, ctx):
        if purpose == "plan":
            text = self._plan(ctx)
        elif purpose == "rank":
            text = self._rank(ctx)
        elif purpose == "interpret":
            text = self._interpret(ctx)
        elif purpose == "critic":
            text = self._critic(ctx)
        else:
            raise ValueError(f"Unknown purpose: {purpose}")

        usage = {
            "model": model,
            "input_tokens": max(1, len(user) // 4),
            "output_tokens": max(1, len(text) // 4),
        }
        self.usage_totals["input"] += usage["input_tokens"]
        self.usage_totals["output"] += usage["output_tokens"]
        return text, usage

    # ---------- mock internals ----------

    def _plan(self, ctx: "AgentContext") -> str:
        keywords = " ".join(ctx.news.keywords) if ctx.news and ctx.news.keywords else ""
        return json.dumps(
            {
                "plan_id": f"plan_{ctx.client_id}_{ctx.news_id}",
                "goal": f"Оценить влияние новости {ctx.news_id} на клиента {ctx.client_id}",
                "steps": [
                    {
                        "step_id": 1,
                        "tool": "get_company_profile",
                        "args": {"client_id": ctx.client_id},
                        "purpose": "Получить профиль компании",
                    },
                    {
                        "step_id": 2,
                        "tool": "get_counterparties",
                        "args": {"client_id": ctx.client_id},
                        "purpose": "Понять деловые связи",
                    },
                    {
                        "step_id": 3,
                        "tool": "search_alfa_analytics",
                        "args": {"query": keywords},
                        "purpose": "Найти релевантную аналитику ЦМИ",
                    },
                ],
            },
            ensure_ascii=False,
        )

    def _rank(self, ctx: "AgentContext") -> str:
        profile = ctx.profile
        news = ctx.news

        score = 0.3
        reasons: list[str] = []
        matched: list[str] = []

        credit_kw = {"ставка", "кредит", "цб", "деньги", "инфляция"}
        trade_kw = {"санкции", "экспорт", "импорт", "поставки", "валюта", "рубль", "курс"}
        kw = {k.lower() for k in (news.keywords or [])}

        if "Кредит" in profile.products and (kw & credit_kw):
            score += 0.4
            matched.append("CL_PRODUCT_LOA_MARK")
            reasons.append(
                "У компании есть кредитные продукты, новость затрагивает стоимость фондирования."
            )
        if ("Банковские гарантии" in profile.products or profile.factoring_mark) and (kw & credit_kw):
            score += 0.3
            matched.append("CL_PRODUCT_GAR_MARK")
            reasons.append("Гарантии/факторинг чувствительны к ставке.")
        if profile.fts_flag and (kw & trade_kw):
            score += 0.3
            matched.append("FTS_FLAG")
            reasons.append("Компания ведёт ВЭД, событие может повлиять на цепочки поставок.")
        if "Депозит" in profile.products and "ставка" in kw:
            score += 0.1
            matched.append("CL_PRODUCT_DEP_MARK")
            reasons.append("Депозитный портфель чувствителен к ставке.")

        if not reasons:
            reasons.append("Событие затрагивает отрасль компании, но не ключевые параметры.")

        score = min(round(score, 2), 1.0)
        verdict = "relevant" if score >= 0.6 else ("borderline" if score >= 0.3 else "irrelevant")
        return json.dumps(
            {
                "news_id": news.news_id,
                "score": score,
                "verdict": verdict,
                "reasoning": " ".join(reasons),
                "matched_features": matched,
            },
            ensure_ascii=False,
        )

    def _interpret(self, ctx: "AgentContext") -> str:
        profile = ctx.profile
        news = ctx.news
        rank = ctx.rank_result
        analytics = ctx.analytics
        relevant = [c for c in analytics if c.score > 0]

        sources: list[dict] = []
        src_map: dict[str, str] = {}

        news_src_id = "src_1"
        sources.append(
            {
                "id": news_src_id,
                "type": "news",
                "title": news.title,
                "url": news.url,
                "published_at": news.published_at.isoformat(),
                "snippet": news.summary[:200],
            }
        )
        src_map[news.news_id] = news_src_id

        for i, chunk in enumerate(relevant, start=2):
            cid = f"src_{i}"
            sources.append(
                {
                    "id": cid,
                    "type": "bank_analytics",
                    "title": chunk.title,
                    "url": None,
                    "published_at": chunk.published_at.isoformat(),
                    "snippet": chunk.snippet[:200],
                }
            )
            src_map[chunk.chunk_id] = cid

        key_facts = [s.strip() for s in news.body.split(". ") if s.strip()][:3] or [news.summary]

        products_str = ", ".join(profile.products) or "нет активных продуктов"
        why_text = (
            f"Компания «{profile.company_name}» работает в отрасли «{profile.industry}», "
            f"активные продукты: {products_str}. Событие «{news.title}» влияет на бизнес "
            f"через эти направления."
        )
        why = {"text": why_text, "claim_type": "ai_inference", "citations": [news_src_id]}

        analytics_srcs = [src_map[c.chunk_id] for c in relevant]
        risks: list[dict] = []
        if "Кредит" in profile.products:
            risks.append(
                {
                    "text": "Стоимость обслуживания кредитного портфеля может остаться на текущем уровне или вырасти.",
                    "claim_type": "bank_analytics",
                    "citations": [news_src_id] + analytics_srcs[:1],
                }
            )
        if "санкции" in {k.lower() for k in news.keywords}:
            risks.append(
                {
                    "text": "Возможны разрывы контрактов с иностранными партнёрами.",
                    "claim_type": "ai_inference",
                    "citations": [news_src_id],
                }
            )
        if not risks:
            risks = [
                {
                    "text": "Прямых рисков для компании не выявлено.",
                    "claim_type": "ai_inference",
                    "citations": [news_src_id],
                }
            ]

        opportunities: list[dict] = []
        if "Кредит" in profile.products and relevant:
            opportunities.append(
                {
                    "text": "Есть окно для фиксации ставки по текущим обязательствам до следующего заседания.",
                    "claim_type": "ai_inference",
                    "citations": [news_src_id] + analytics_srcs[:1],
                }
            )
        if "Депозит" in profile.products:
            opportunities.append(
                {
                    "text": "Высокие ставки поддерживают доходность депозитного портфеля.",
                    "claim_type": "ai_inference",
                    "citations": [news_src_id],
                }
            )
        if not opportunities:
            opportunities = [
                {
                    "text": "Существенных возможностей не выявлено.",
                    "claim_type": "ai_inference",
                    "citations": [news_src_id],
                }
            ]

        actions = [
            {
                "text": "Обсудить с банком структуру долга и сценарии рефинансирования.",
                "claim_type": "ai_inference",
                "citations": [news_src_id],
            }
        ]

        bank_perspective = None
        if relevant:
            top = relevant[0]
            bank_perspective = {
                "analysis": top.snippet,
                "source_url": None,
            }

        status = "ok" if bank_perspective else "partial"
        warnings = [] if bank_perspective else ["Нет релевантной аналитики Альфа-Банка"]

        ai_summary = {
            "text": (
                f"Событие «{news.title}» значимо для {profile.company_name}: {rank.reasoning}"
            ),
            "model": "mock-llm",
            "disclaimer": "Сформулировано AI на основе фактов, аналитики Альфа-Банка и данных о компании.",
        }

        body = {
            "insight_id": f"ins_{ctx.client_id}_{ctx.news_id}",
            "client_context": {
                "client_id": profile.client_id,
                "company_name": profile.company_name,
                "industry": profile.industry,
                "products": profile.products,
            },
            "event": {
                "event_id": news.news_id,
                "title": news.title,
                "source_url": news.url,
                "source_type": "external_news",
                "published_at": news.published_at.isoformat(),
                "summary": news.summary,
                "key_facts": key_facts,
            },
            "relevance": {"score": rank.score, "reasoning": rank.reasoning},
            "interpretation": {
                "why_it_matters": why,
                "risks": risks,
                "opportunities": opportunities,
                "actions": actions,
            },
            "bank_perspective": bank_perspective,
            "ai_summary": ai_summary,
            "sources": sources,
        }
        detail = {
            "schema_version": "1.0.0",
            "status": status,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "warnings": warnings,
            "insight": body,
        }
        return json.dumps(detail, ensure_ascii=False)

    def _critic(self, ctx: "AgentContext") -> str:
        self._critic_calls += 1
        if self.fail_first_critic and self._critic_calls == 1:
            return json.dumps(
                {"ok": False, "warnings": ["Мок-критик: намеренный отказ для теста ретраев"]},
                ensure_ascii=False,
            )

        detail = ctx.insight
        source_ids = {s.id for s in detail.insight.sources}
        warnings: list[str] = []

        groups = {
            "why_it_matters": [detail.insight.interpretation.why_it_matters],
            "risks": detail.insight.interpretation.risks,
            "opportunities": detail.insight.interpretation.opportunities,
            "actions": detail.insight.interpretation.actions,
        }
        for group, sections in groups.items():
            for s in sections:
                missing = set(s.citations) - source_ids
                if missing:
                    warnings.append(f"{group}: битые цитаты {sorted(missing)}")

        if detail.insight.bank_perspective is None and not detail.warnings:
            warnings.append("Нет аналитики банка и нет предупреждения")

        return json.dumps({"ok": not warnings, "warnings": warnings}, ensure_ascii=False)