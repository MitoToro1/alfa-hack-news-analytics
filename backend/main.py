"""Alfa Hack — News Analytics Backend.

Endpoints:
  GET  /health
  GET  /api/insights                         (feed for client)
  GET  /api/insights/{client_id}/{news_id}   (cache-first by news_id OR insight_id)
  POST /api/insights/arbitrary               (jury test: any news)
  POST /api/chat                             (Q&A over cached insight)
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi import FastAPI, HTTPException, Query  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from agent.budget import BudgetExceeded, BudgetTracker  # noqa: E402
from agent.chat import ChatAgent  # noqa: E402
from agent.llm_real import RealLLMClient  # noqa: E402
from agent.runner import AgentError, AgentRunner  # noqa: E402
from schemas.insight import InsightDetail, InsightCard  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("alfa-backend")

ALLOWED_CLIENTS = {"SYN_1", "SYN_2", "SYN_3"}
REQUIRED_ENV = (
    "LLM_BASE_URL",
    "LLM_API_KEY",
    "LLM_MODEL_PLAN",
    "LLM_MODEL_RANK",
    "LLM_MODEL_INTERPRET",
    "LLM_MODEL_CRITIC",
)
AGENT_TIMEOUT_SEC = 150.0
CHAT_TIMEOUT_SEC = 60.0
CACHE_DIR = PROJECT_ROOT / "evals" / "insights"
USER_INSIGHTS_DIR = PROJECT_ROOT / "data" / "user_insights"

_llm: RealLLMClient | None = None
_runner: AgentRunner | None = None
_cache: dict[str, dict] = {}
_by_event: dict[tuple[str, str], str] = {}
_agent_lock = asyncio.Lock()




def _sanitize_text(text: str) -> str:
    """Убирает технический жаргон из ответов для пользователя."""
    if not isinstance(text, str):
        return text
    replacements = [
        ("impact.formula", "расчет"),
        ("impact.formula:", "расчет:"),
        ("needs_data=true", "не хватает данных"),
        ("needs_data=False", ""),
        ("needs_data: true", "не хватает данных"),
        ("needs_data: false", ""),
        ("needs_data", "нехватка данных"),
        ("ai_inference", "вывод"),
        ("bank_analytics", "аналитика банка"),
        ("claim_type", ""),
        ("RAG", ""),
        ("JSON", ""),
    ]
    for old, new in replacements:
        text = text.replace(old, new)
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\(\s*\)", "", text)
    return text.strip()


def _sanitize_insight(insight_data: dict) -> dict:
    """Применяет sanitize ко всем текстовым полям инсайта."""
    ins = insight_data.get("insight", {})
    if isinstance(ins.get("ai_summary"), dict):
        ins["ai_summary"]["text"] = _sanitize_text(ins["ai_summary"].get("text", ""))
    interp = ins.get("interpretation", {})
    if isinstance(interp.get("why_it_matters"), dict):
        interp["why_it_matters"]["text"] = _sanitize_text(interp["why_it_matters"].get("text", ""))
    for k in ("risks", "opportunities", "actions"):
        for item in interp.get(k, []):
            if isinstance(item, dict):
                item["text"] = _sanitize_text(item.get("text", ""))
    if isinstance(ins.get("impact"), dict):
        ins["impact"]["formula"] = None
    return insight_data


def _missing_env() -> list[str]:
    return [k for k in REQUIRED_ENV if not os.getenv(k)]


def _get_runner() -> AgentRunner:
    global _llm, _runner
    if _runner is None:
        missing = _missing_env()
        if missing:
            raise HTTPException(
                500,
                f"Config error: missing env vars: {missing}. "
                f"Скопируйте .env.example -> .env и заполните значения.",
            )
        _llm = RealLLMClient(budget=BudgetTracker())
        _runner = AgentRunner(llm=_llm)
    return _runner


def _fake_cached_trace(insight_id: str) -> list[dict]:
    now = datetime.now(timezone.utc).isoformat()
    return [
        {"index": 0, "state": "load_news", "label_ru": "Загрузка новости (кэш)",
         "icon": "inbox", "started_at": now, "duration_ms": 1,
         "summary": "cached", "result_status": "ok",
         "tools_called": [], "llm_usage": {}},
        {"index": 1, "state": "done", "label_ru": "Готово (из кэша)",
         "icon": "check-circle", "started_at": now, "duration_ms": 1,
         "summary": f"cached {insight_id}", "result_status": "ok",
         "tools_called": [], "llm_usage": {}},
    ]


NEWS_PATH = PROJECT_ROOT / "mock_data" / "news.json"


def _load_news_meta() -> dict[str, dict]:
    """news_id -> {url, source} из mock_data/news.json (ссылки только проверенные)."""
    try:
        items = json.loads(NEWS_PATH.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        log.warning("news meta not loaded: %s", exc)
        return {}
    return {n["news_id"]: n for n in items if isinstance(n, dict) and n.get("news_id")}


def _attach_news_meta(data: dict, meta: dict[str, dict]) -> dict:
    """Добавляет к готовому разбору ссылку на первоисточник и название издания, если их нет."""
    ins = data.get("insight") or {}
    event = ins.get("event") or {}
    news = meta.get(event.get("event_id") or "")
    if not news:
        return data
    url = news.get("url")
    if url and not event.get("source_url"):
        event["source_url"] = url
    if news.get("source") and not event.get("source_name"):
        event["source_name"] = news["source"]
    for src in ins.get("sources") or []:
        if isinstance(src, dict) and src.get("id") == event.get("event_id") and url and not src.get("url"):
            src["url"] = url
    return data


def _warm_cache() -> int:
    if not CACHE_DIR.exists():
        log.warning("Cache dir not found: %s", CACHE_DIR)
        return 0
    count = 0
    news_meta = _load_news_meta()
    for p in sorted(CACHE_DIR.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            ins = data.get("insight") or {}
            iid = ins.get("insight_id")
            cid = (ins.get("client_context") or {}).get("client_id")
            nid = (ins.get("event") or {}).get("event_id")
            if not (iid and cid and nid):
                log.warning("Skip %s: missing id fields", p.name)
                continue
            real_trace = data.get("trace")
            if not real_trace:
                real_trace = _fake_cached_trace(iid)
            data = _attach_news_meta(_sanitize_insight(data), news_meta)
            _cache[iid] = {"full": data, "trace": real_trace, "source": "preloaded"}
            _by_event[(cid, nid)] = iid
            count += 1
        except Exception as exc:  # noqa: BLE001
            log.warning("Skip %s: %s", p.name, exc)
    log.info("Cache warmed: %d insights", count)
    return count


def _safe_id(value: str) -> bool:
    return bool(value) and value not in {".", ".."} and "/" not in value and "\\" not in value


def _persist_user_insight(client_id: str, insight_id: str, full: dict, trace: list) -> None:
    """Атомарно пишет разбор /check. Ошибка записи не ломает ответ."""
    if not _safe_id(client_id) or not _safe_id(insight_id):
        log.warning("Skip persist: unsafe id %s/%s", client_id, insight_id)
        return
    try:
        folder = USER_INSIGHTS_DIR / client_id
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"{insight_id}.json"
        tmp = target.with_suffix(".json.tmp")
        payload = {"full": full, "trace": trace}
        tmp.write_text(json.dumps(payload, ensure_ascii=False, default=str), encoding="utf-8")
        tmp.replace(target)
    except Exception as exc:  # noqa: BLE001
        log.warning("Failed to persist user insight %s: %s", insight_id, exc)


def _load_user_insights() -> int:
    """Подгружает сохранённые /check в кэш. В ленту они не попадают: source != preloaded."""
    if not USER_INSIGHTS_DIR.exists():
        return 0
    count = 0
    for path in sorted(USER_INSIGHTS_DIR.glob("*/*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            full = data.get("full") if isinstance(data, dict) else None
            if not isinstance(full, dict):
                log.warning("Skip %s: no full insight", path.name)
                continue
            ins = full.get("insight") or {}
            iid = ins.get("insight_id")
            cid = (ins.get("client_context") or {}).get("client_id")
            nid = (ins.get("event") or {}).get("event_id")
            if not (iid and cid):
                log.warning("Skip %s: missing id fields", path.name)
                continue
            if _cache.get(iid, {}).get("source") == "preloaded":
                continue
            trace = data.get("trace") if isinstance(data.get("trace"), list) else []
            _cache[iid] = {"full": full, "trace": trace, "source": "arbitrary"}
            if nid:
                _by_event[(cid, nid)] = iid
            count += 1
        except Exception as exc:  # noqa: BLE001
            log.warning("Skip %s: %s", path.name, exc)
    log.info("User insights loaded: %d", count)
    return count


@asynccontextmanager
async def lifespan(app: FastAPI):
    missing = _missing_env()
    if missing:
        log.error("=" * 60)
        log.error("CONFIG ERROR — missing env vars:")
        for k in missing:
            log.error("  - %s", k)
        log.error("Скопируйте .env.example в .env и заполните. Ручки вернут 500.")
        log.error("=" * 60)
    _warm_cache()
    _load_user_insights()
    log.info("Backend ready on http://0.0.0.0:8000 (docs: /docs)")
    yield
    global _llm
    if _llm is not None:
        try:
            await _llm.aclose()
        except Exception:  # noqa: BLE001
            pass
        _llm = None


app = FastAPI(title="Alfa Hack — News Analytics Backend", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request, call_next):
    t0 = datetime.now(timezone.utc)
    log.info("-> %s %s", request.method, request.url.path)
    try:
        response = await call_next(request)
    except Exception:
        log.exception("<- 500 %s", request.url.path)
        raise
    dt = (datetime.now(timezone.utc) - t0).total_seconds() * 1000
    log.info("<- %s %s (%.0fms)", response.status_code, request.url.path, dt)
    return response


ARBITRARY_TITLE_MAX = 500
ARBITRARY_BODY_MAX = 20_000  # = BODY_MAX in ui CheckNewsScreen.tsx


class ArbitraryRequest(BaseModel):
    client_id: str
    title: str
    body: str
    url: str | None = None


class ChatRequest(BaseModel):
    insight_id: str
    question: str


@app.get("/health")
def health():
    spent = 0.0
    if _llm is not None:
        try:
            spent = _llm.budget.status().get("spent_rub", 0.0)
        except Exception:  # noqa: BLE001
            pass
    return {
        "status": "ok",
        "cached_insights": len(_cache),
        "spent_rub_today": spent,
        "env_ok": not _missing_env(),
    }


@app.get("/api/insights")
def get_insights_feed(client_id: str):
    """Возвращает список карточек для ленты."""
    if client_id not in ALLOWED_CLIENTS:
        raise HTTPException(404, f"Unknown client_id: {client_id}. Allowed: {sorted(ALLOWED_CLIENTS)}")

    feed = []
    for iid, cached in _cache.items():
        # Показываем в ленте ТОЛЬКО предзагруженные (12 базовых кейсов),
        # а не результаты /check или одиночных запросов
        if cached.get("source") != "preloaded":
            continue
        data = cached["full"]
        ins = data.get("insight", {})
        if ins.get("client_context", {}).get("client_id") == client_id:
            preview_text = ins.get("ai_summary", {}).get("text") or ins.get("interpretation", {}).get("why_it_matters", {}).get("text", "")
            feed.append({
                "insight_id": ins.get("insight_id"),
                "title": ins.get("event", {}).get("title", "Без названия"),
                "source_type": ins.get("event", {}).get("source_type", "external_news"),
                "published_at": ins.get("event", {}).get("published_at"),
                "relevance_score": ins.get("relevance", {}).get("score", 0.5),
                "has_bank_perspective": ins.get("bank_perspective") is not None,
                "risks_count": len(ins.get("interpretation", {}).get("risks", [])),
                "opportunities_count": len(ins.get("interpretation", {}).get("opportunities", [])),
                "preview": preview_text[:150] + "..." if preview_text else "",
                "impact": {
                    "amount_rub": ins.get("impact", {}).get("amount_rub"),
                    "type": ins.get("impact", {}).get("type"),
                    "period": ins.get("impact", {}).get("period"),
                    "needs_data": ins.get("impact", {}).get("needs_data"),
                    "data_required_hint": ins.get("impact", {}).get("data_required_hint")
                } if ins.get("impact") else None,
                "matched_features": ins.get("relevance", {}).get("matched_features", []),
                "status": data.get("status", "ok"),
                "warnings": data.get("warnings", [])
            })
    
    # Сортируем по релевантности
    feed.sort(key=lambda x: x.get("relevance_score", 0), reverse=True)
    return feed


@app.get("/api/insights/{client_id}/{news_id}")
async def get_insight(client_id: str, news_id: str, refresh: bool = Query(False)):
    if client_id not in ALLOWED_CLIENTS:
        raise HTTPException(404, f"Unknown client_id: {client_id}. Allowed: {sorted(ALLOWED_CLIENTS)}")

    # ФИКС: Если фронтенд прислал insight_id (начинается с "ins_")
    if news_id.startswith("ins_"):
        # 1. Пробуем найти в кэше
        if news_id in _cache:
            cached = _cache[news_id]
            cached_client = cached["full"].get("insight", {}).get("client_context", {}).get("client_id")
            if cached_client != client_id:
                raise HTTPException(404, f"Insight {news_id} не принадлежит клиенту {client_id}")
            log.info("CACHE HIT by insight_id: %s", news_id)
            return {**cached["full"], "trace": cached["trace"]}
        
        # 2. Если не в кэше, пытаемся вытащить news_id (ins_SYN_2_news_002 -> news_002)
        parts = news_id.split("_")
        if len(parts) >= 5:
            real_news_id = "_".join(parts[3:])
            key = (client_id, real_news_id)
            if key in _by_event:
                iid = _by_event[key]
                cached = _cache[iid]
                log.info("CACHE HIT by parsed news_id: %s -> %s", news_id, iid)
                return {**cached["full"], "trace": cached["trace"]}
        
        raise HTTPException(404, f"Insight {news_id} не найден в кэше")

    # Обычный news_id (например, news_001)
    key = (client_id, news_id)
    if not refresh and key in _by_event:
        iid = _by_event[key]
        log.info("CACHE HIT %s/%s -> %s", client_id, news_id, iid)
        cached = _cache[iid]
        return {**cached["full"], "trace": cached["trace"]}

    # bare news id of an already analysed fresh news (user_xxx) -> cached ins_<client>_<news>
    if not refresh:
        iid = f"ins_{client_id}_{news_id}"
        cached = _cache.get(iid)
        if cached:
            cached_client = cached["full"].get("insight", {}).get("client_context", {}).get("client_id")
            if cached_client == client_id:
                log.info("CACHE HIT by derived insight_id %s/%s -> %s", client_id, news_id, iid)
                return {**cached["full"], "trace": cached["trace"]}

    log.info("CACHE MISS %s/%s, calling agent...", client_id, news_id)
    runner = _get_runner()
    try:
        async with _agent_lock:
            detail = await asyncio.wait_for(runner.run(client_id, news_id), timeout=AGENT_TIMEOUT_SEC)
            trace = runner.get_trace()
    except asyncio.TimeoutError:
        raise HTTPException(504, f"Agent timeout after {AGENT_TIMEOUT_SEC}s")
    except AgentError as exc:
        if "не найдена" in str(exc).lower() or "not found" in str(exc).lower():
            raise HTTPException(404, f"Новость {news_id} не найдена")
        raise HTTPException(500, f"Agent error: {exc}")
    except BudgetExceeded as exc:
        raise HTTPException(429, f"Budget exceeded: {exc}")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        log.exception("Unhandled error in get_insight")
        raise HTTPException(500, f"Internal error: {exc}")

    iid = detail.insight.insight_id
    full = detail.model_dump()
    # Скрываем формулу от фронтенда
    if "impact" in full.get("insight", {}) and full["insight"]["impact"]:
        full["insight"]["impact"]["formula"] = None
    _cache[iid] = {"full": full, "trace": trace, "source": "generated"}
    _by_event[key] = iid
    log.info("Agent done, cached %s", iid)
    return {**full, "trace": trace}


def _safe_http_url(url):
    """Only http(s) links reach the card: javascript:/data: etc. are dropped."""
    if not isinstance(url, str):
        return None
    url = url.strip()
    if not url or len(url) > 2000 or not url.lower().startswith(("http://", "https://")):
        return None
    return url


@app.post("/api/insights/arbitrary")
async def arbitrary(payload: ArbitraryRequest):
    if payload.client_id not in ALLOWED_CLIENTS:
        raise HTTPException(404, f"Unknown client_id: {payload.client_id}. Allowed: {sorted(ALLOWED_CLIENTS)}")
    if not payload.title.strip() or not payload.body.strip():
        raise HTTPException(422, "Нужны заголовок и текст новости.")
    if len(payload.title.strip()) > ARBITRARY_TITLE_MAX:
        raise HTTPException(422, f"Заголовок длиннее {ARBITRARY_TITLE_MAX} символов.")
    if len(payload.body.strip()) > ARBITRARY_BODY_MAX:
        raise HTTPException(422, f"Текст длиннее {ARBITRARY_BODY_MAX:,} символов.".replace(",", " "))

    runner = _get_runner()
    try:
        async with _agent_lock:
            detail = await asyncio.wait_for(
                runner.run_arbitrary(
                    client_id=payload.client_id,
                    title=payload.title.strip(),
                    body=payload.body.strip(),
                    url=_safe_http_url(payload.url),
                ),
                timeout=AGENT_TIMEOUT_SEC,
            )
            trace = runner.get_trace()
    except asyncio.TimeoutError:
        raise HTTPException(504, f"Agent timeout after {AGENT_TIMEOUT_SEC}s")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        if isinstance(exc, BudgetExceeded) or isinstance(exc.__cause__, BudgetExceeded):
            raise HTTPException(429, "Дневной лимит проверок исчерпан. Попробуйте завтра.")
        log.exception("Unhandled error in arbitrary")
        raise HTTPException(500, f"Agent error: {exc}")

    iid = detail.insight.insight_id
    full = detail.model_dump()
    # Скрываем формулу от фронтенда
    if "impact" in full.get("insight", {}) and full["insight"]["impact"]:
        full["insight"]["impact"]["formula"] = None
    _cache[iid] = {"full": full, "trace": trace, "source": "arbitrary"}
    _persist_user_insight(payload.client_id, iid, full, trace)
    return {**full, "trace": trace}


@app.post("/api/chat")
async def chat(payload: ChatRequest):
    if payload.insight_id not in _cache:
        raise HTTPException(
            404,
            f"Insight {payload.insight_id} not in cache. "
            f"Generate it first via /api/insights/{{client_id}}/{{news_id}} or /api/insights/arbitrary.",
        )
    if not payload.question.strip():
        raise HTTPException(422, "question must be non-empty")

    insight = InsightDetail.model_validate(_cache[payload.insight_id]["full"])
    llm = _get_runner().llm
    agent = ChatAgent(llm=llm)
    try:
        answer = await asyncio.wait_for(agent.answer(insight, payload.question.strip()), timeout=CHAT_TIMEOUT_SEC)
    except asyncio.TimeoutError:
        raise HTTPException(504, f"Chat timeout after {CHAT_TIMEOUT_SEC}s")
    except Exception as exc:  # noqa: BLE001
        log.exception("Chat error")
        raise HTTPException(500, f"Chat error: {exc}")

    return {"answer": answer}