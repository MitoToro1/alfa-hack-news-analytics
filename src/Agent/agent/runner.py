from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Awaitable, Callable

from agent.json_utils import extract_json
from agent.llm import LLMClient
from agent.state import AgentContext, AgentState, TraceStep
from schemas.insight import InsightDetail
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
        f"counterparties: {cps}\n"
        "</client_context>\n"
        f"<news>\n<id>{news.news_id}</id>\n<title>{news.title}</title>\n"
        f"<url>{news.url}</url>\n<summary>{news.summary}</summary>\n<body>{news.body}</body>\n</news>\n"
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

    async def run(self, client_id: str, news_id: str) -> InsightDetail:
        ctx = AgentContext(client_id=client_id, news_id=news_id)
        self.last_ctx = ctx
        try:
            _verbose = os.environ.get("LLM_VERBOSE", "0") == "1"
            while ctx.state not in (AgentState.DONE, AgentState.FAILED):
                handler = self._handlers.get(ctx.state)
                if handler is None:
                    raise AgentError(f"Нет обработчика для состояния {ctx.state}", ctx)
                if _verbose:
                    print(f"[RUNNER] -> {ctx.state.value} client={ctx.client_id} news={ctx.news_id}", file=sys.stderr)
                    _t = time.time()
                    await handler(ctx)
                    print(f"[RUNNER] <- {ctx.state.value} ({time.time() - _t:.2f}s)", file=sys.stderr)
                else:
                    await handler(ctx)
        except AgentError:
            raise
        except Exception as exc:
            failed = ctx.state
            ctx.state = AgentState.FAILED
            ctx.warnings.append(f"Ошибка в состоянии {failed.value}: {exc}")
            raise AgentError(f"Agent failed at {failed.value}: {exc}", ctx) from exc

        if ctx.state == AgentState.FAILED:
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
            plan = AgentPlan.model_validate(extract_json(text))
        except Exception as exc:
            raise AgentError(f"План не прошёл валидацию: {exc}", ctx) from exc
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
            rank = RankResult.model_validate(extract_json(text))
        except Exception as exc:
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
        try:
            detail = InsightDetail.model_validate(extract_json(text))
        except Exception as exc:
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
        if current >= self.max_retries:
            ctx.warnings.extend(warns)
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
        ctx.trace.append(
            TraceStep(
                state=ctx.state,
                started_at=started,
                duration_ms=duration,
                summary=summary,
                result_status=status,
                tools_called=tools or [],
                llm_usage=llm_usage or {},
            )
        )