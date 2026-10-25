import asyncio

import pytest

from types import SimpleNamespace

from agent.llm import MockLLMClient
from agent.runner import AgentError, AgentRunner, _is_rate_news
from agent.state import AgentState
from schemas.insight import InsightDetail


def _run(coro):
    return asyncio.run(coro)


def test_full_flow_syn1_news001():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    detail = _run(runner.run(client_id="SYN_1", news_id="news_001"))

    assert isinstance(detail, InsightDetail)
    assert detail.status.value in {"ok", "partial"}
    assert detail.insight.client_context.client_id == "SYN_1"
    assert detail.insight.event.event_id == "news_001"
    assert detail.insight.interpretation.why_it_matters.text
    assert detail.insight.bank_perspective is not None

    source_ids = {s.id for s in detail.insight.sources}
    assert source_ids
    sections = [
        detail.insight.interpretation.why_it_matters,
        *detail.insight.interpretation.risks,
        *detail.insight.interpretation.opportunities,
        *detail.insight.interpretation.actions,
    ]
    for section in sections:
        assert set(section.citations) <= source_ids


def test_no_analytics_gives_partial():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    detail = _run(runner.run(client_id="SYN_3", news_id="news_006"))

    assert detail.status.value == "partial"
    assert detail.insight.bank_perspective is None
    assert any("аналитик" in w.lower() for w in detail.warnings)


def test_trace_state_order():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    _run(runner.run(client_id="SYN_1", news_id="news_001"))

    states = [step.state for step in runner.last_ctx.trace]
    assert states == [
        AgentState.LOAD_NEWS,
        AgentState.PLAN,
        AgentState.FETCH_PROFILE,
        AgentState.FETCH_ANALYTICS,
        AgentState.RANK,
        AgentState.INTERPRET,
        AgentState.CRITIC,
    ]
    for step in runner.last_ctx.trace:
        assert step.duration_ms >= 0


def test_retry_on_critic_failure():
    llm = MockLLMClient(fail_first_critic=True)
    runner = AgentRunner(llm=llm, max_retries=1)
    detail = _run(runner.run(client_id="SYN_1", news_id="news_001"))

    assert detail is not None
    states = [step.state for step in runner.last_ctx.trace]
    assert states.count(AgentState.INTERPRET) == 2
    assert states.count(AgentState.CRITIC) == 2
    assert states[-1] == AgentState.CRITIC


def test_unknown_client_raises():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    with pytest.raises(AgentError):
        _run(runner.run(client_id="UNKNOWN", news_id="news_001"))


def test_unknown_news_raises():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    with pytest.raises(AgentError):
        _run(runner.run(client_id="SYN_1", news_id="news_999"))


def test_bank_of_russia_title_is_rate_news():
    news = SimpleNamespace(title="Банк России сохранил ключевую ставку", keywords=[])
    assert _is_rate_news(news) is True