import asyncio
import time

import agent.runner as runner_mod
from agent.llm import MockLLMClient
from agent.runner import FALLBACK_NOTE, AgentRunner, _build_fallback_insight
from schemas.insight import InsightDetail


class CountingLLM(MockLLMClient):
    def __init__(self, bad_interpret=0, slow_purpose=None, delay=0.0, **kw):
        super().__init__(**kw)
        self.bad_interpret = bad_interpret
        self.slow_purpose = slow_purpose
        self.delay = delay
        self.interpret_calls = 0

    async def complete(self, *args, **kwargs):
        purpose = kwargs.get("purpose")
        if purpose == self.slow_purpose:
            await asyncio.sleep(self.delay)
        if purpose == "interpret":
            self.interpret_calls += 1
            if self.interpret_calls <= self.bad_interpret:
                return '{"insight": {"interpretation": {"risks": ["only a string risk"]}, "relevance": 5}}', {}
        return await super().complete(*args, **kwargs)


def _run(llm):
    r = AgentRunner(llm=llm)
    return asyncio.run(r.run(client_id="SYN_1", news_id="news_001")), r


def test_retry_skipped_when_low_budget(monkeypatch):
    monkeypatch.setattr(runner_mod, "INTERPRET_RETRY_MIN_SEC", 10_000.0)
    llm = CountingLLM(bad_interpret=1)
    detail, _ = _run(llm)
    assert llm.interpret_calls == 1
    assert detail.status.value == "partial"
    assert FALLBACK_NOTE in detail.warnings


def test_fallback_on_repeated_invalid_output():
    llm = CountingLLM(bad_interpret=5)
    detail, _ = _run(llm)
    assert llm.interpret_calls == 2
    assert detail.status.value == "partial"
    assert detail.insight.interpretation.why_it_matters.text
    assert [s.type.value for s in detail.insight.sources] == ["news", "client_data"]
    # sections salvaged from the coerced partial payload
    assert any("string risk" in r.text for r in detail.insight.interpretation.risks)


def test_fallback_on_internal_timeout(monkeypatch):
    monkeypatch.setattr(runner_mod, "AGENT_INTERNAL_DEADLINE_SEC", 0.3)
    llm = CountingLLM(slow_purpose="interpret", delay=2.0)
    t0 = time.monotonic()
    detail, _ = _run(llm)
    assert time.monotonic() - t0 < 1.5
    assert detail.status.value == "partial"
    assert FALLBACK_NOTE in detail.warnings
    assert detail.insight.event.event_id == "news_001"


def test_fallback_object_validates_against_schema():
    llm = MockLLMClient()
    r = AgentRunner(llm=llm)
    asyncio.run(r.run(client_id="SYN_1", news_id="news_001"))
    ctx = r.last_ctx
    ctx.last_interpret_payload = {"interpretation": {"why_it_matters": ["a", "b"], "risks": "x", "actions": [None, 3]}}
    detail = _build_fallback_insight(ctx, "test")
    again = InsightDetail.model_validate(detail.model_dump(mode="json"))
    assert again.status.value == "partial"
    assert again.insight.impact.amount_rub is None
    assert again.insight.bank_perspective is None
    assert again.insight.relevance.score == ctx.rank_result.score


def test_fallback_warnings_hide_technical_reason():
    from agent.runner import _build_fallback_insight
    from tests.test_section_coercion import _ctx

    ctx, _ = _ctx()
    detail = _build_fallback_insight(ctx, "interpret: 1 validation error for InsightDetail")
    assert detail.warnings == [FALLBACK_NOTE]
    assert detail.status.value == "partial"

