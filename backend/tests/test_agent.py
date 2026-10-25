import asyncio

import pytest

from types import SimpleNamespace

from agent.llm import MockLLMClient
from agent.runner import AgentError, AgentRunner, _apply_fresh_rate_amount, _is_rate_news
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


def test_user_checked_insight_survives_reload(tmp_path, monkeypatch):
    import main as backend_main
    from fastapi.testclient import TestClient

    monkeypatch.setattr(backend_main, "USER_INSIGHTS_DIR", tmp_path)
    insight_id = "ins_SYN_1_user_persist"
    full = {
        "status": "ok",
        "insight": {
            "insight_id": insight_id,
            "client_context": {"client_id": "SYN_1"},
            "event": {"event_id": "user_persist", "title": "Проверка"},
        },
    }
    backend_main._persist_user_insight("SYN_1", insight_id, full, [{"index": 0}])
    backend_main._cache.pop(insight_id, None)
    with TestClient(backend_main.app) as client:
        response = client.get(f"/api/insights/SYN_1/{insight_id}")
        assert response.status_code == 200
        assert response.json()["insight"]["insight_id"] == insight_id
        feed = client.get("/api/insights", params={"client_id": "SYN_1"})
        assert insight_id not in {item["insight_id"] for item in feed.json()}


def test_irrelevant_news_has_no_bank_perspective():
    from agent.runner import _drop_irrelevant_bank_view

    insight = {
        "relevance": {"score": 0},
        "bank_perspective": {
            "analysis": "Ставка сохранится до конца квартала.",
            "source_url": None,
            "source_title": "Ключевая ставка ЦБ РФ: ставка без изменения на 14,0%, риторика стала жестче",
        },
    }
    out = {"status": "ok"}
    _drop_irrelevant_bank_view(insight, out)
    assert insight["bank_perspective"] is None
    assert out["status"] == "partial"


def test_irrelevant_news_drops_cmi_sources():
    from agent.runner import _drop_irrelevant_bank_view

    insight = {
        "relevance": {"score": 0},
        "bank_perspective": {"analysis": "Ставка сохранится.", "source_title": "Ключевая ставка ЦБ РФ"},
        "sources": [
            {"id": "news_1", "type": "news", "title": "Футбол"},
            {"id": "ana_001", "type": "bank_analytics", "title": "Ключевая ставка ЦБ РФ"},
        ],
        "interpretation": {
            "why_it_matters": {"text": "не про клиента", "claim_type": "fact", "citations": ["ana_001", "news_1"]},
        },
    }
    out = {"status": "ok"}
    _drop_irrelevant_bank_view(insight, out)
    assert [source["id"] for source in insight["sources"]] == ["news_1"]
    assert insight["interpretation"]["why_it_matters"]["citations"] == ["news_1"]
    assert insight["bank_perspective"] is None


def test_bank_of_russia_title_is_rate_news():
    news = SimpleNamespace(title="Банк России сохранил ключевую ставку", keywords=[])
    assert _is_rate_news(news) is True


def test_assumption_warning_not_duplicated():
    news = SimpleNamespace(
        title="Банк России сохранил ключевую ставку",
        summary="Банк России сохранил ключевую ставку на 14%",
        body="",
        keywords=["ставка"],
    )
    profile = SimpleNamespace(
        loan_portfolio_rub=1_200_000_000,
        loan_floating_rate_share=1.0,
        deposit_balance_rub=0,
    )
    insight = {
        "impact": {"amount_rub": None, "needs_data": True, "type": "neutral"},
        "relevance": {"score": 0.9},
    }
    ctx = SimpleNamespace(news=news, profile=profile)
    warnings = ["Отклонение ставки 2 п.п. — модельное Допущение аналитика"]
    _apply_fresh_rate_amount(insight, ctx, warnings)
    assert sum("допущ" in item.lower() for item in warnings) == 1


def test_fact_event_source_type_becomes_external_news():
    from datetime import datetime, timezone

    from agent.runner import _normalize_insight_payload
    from agent.state import AgentContext
    from schemas.insight import InsightDetail

    published = datetime.now(timezone.utc)
    news = SimpleNamespace(
        news_id="user_fact",
        title="Футбол",
        summary="Матч",
        body="Матч закончился.",
        url=None,
        published_at=published,
        keywords=[],
    )
    profile = SimpleNamespace(
        client_id="SYN_1",
        company_name="Компания А",
        industry="торговля",
        products=["Кредит"],
        revenue_rub=1,
        region="Москва",
        fts_flag=False,
        fts_country=None,
        loan_portfolio_rub=0,
        loan_floating_rate_share=0,
        deposit_balance_rub=0,
    )
    ctx = AgentContext(client_id="SYN_1", news_id="user_fact")
    ctx.news = news
    ctx.profile = profile
    payload = {
        "status": "fact",
        "insight": {
            "event": {
                "event_id": "user_fact",
                "title": "Футбол",
                "source_type": "fact",
                "published_at": published.isoformat(),
                "summary": "Матч",
                "key_facts": ["Матч"],
            },
            "relevance": {"score": 0, "reasoning": "не про клиента", "matched_features": []},
            "interpretation": {
                "why_it_matters": {"text": "не важно", "claim_type": "news", "citations": []},
                "risks": [],
                "opportunities": [],
                "actions": [],
            },
            "ai_summary": {"text": "не важно", "model": "m", "disclaimer": "d"},
            "sources": [{"id": "s1", "type": "fact", "title": "Матч"}],
            "impact": {"type": "fact", "amount_rub": None, "needs_data": True},
        },
    }
    detail = InsightDetail.model_validate(_normalize_insight_payload(payload, ctx))
    assert detail.insight.event.source_type.value == "external_news"
    assert detail.status.value == "partial"
    assert detail.insight.interpretation.why_it_matters.claim_type.value == "ai_inference"
    assert detail.insight.sources[0].type.value == "news"
    assert detail.insight.impact.type == "neutral"


def test_missing_bank_material_is_added_to_sources():
    from datetime import datetime, timezone

    from agent.runner import _normalize_insight_payload
    from agent.state import AgentContext

    published = datetime(2026, 9, 11, 12, 0, tzinfo=timezone.utc)
    news = SimpleNamespace(
        news_id="user_bank",
        title="Футбол",
        summary="Матч",
        body="Матч закончился.",
        url=None,
        published_at=published,
        keywords=[],
    )
    profile = SimpleNamespace(
        client_id="SYN_1",
        company_name="Компания А",
        industry="торговля",
        products=["Кредит"],
        revenue_rub=1,
        region="Москва",
        fts_flag=False,
        fts_country=None,
        loan_portfolio_rub=0,
        loan_floating_rate_share=0,
        deposit_balance_rub=0,
    )
    rate = SimpleNamespace(
        chunk_id="ana_001",
        doc_id="doc_rates_14",
        title="Ключевая ставка ЦБ РФ: ставка без изменения на 14,0%, риторика стала жестче",
        published_at=published,
        snippet="Ставка сохраняется.",
        text="Ставка 14%.",
        score=0.9,
    )
    tactics = SimpleNamespace(
        chunk_id="ana_002",
        doc_id="doc_q3_tactics",
        title="Тактический взгляд на 3-й квартал 2026 года: время собирать камни",
        published_at=published,
        snippet="Фиксировать ставки.",
        text="Фиксировать ставки.",
        score=0.4,
    )
    ctx = AgentContext(client_id="SYN_1", news_id="user_bank")
    ctx.news = news
    ctx.profile = profile
    ctx.analytics = [rate, tactics]
    payload = {
        "status": "ok",
        "insight": {
            "event": {
                "event_id": "user_bank",
                "title": "Футбол",
                "source_type": "external_news",
                "published_at": published.isoformat(),
                "summary": "Матч",
                "key_facts": ["Матч"],
            },
            "relevance": {"score": 0.6, "reasoning": "косвенно", "matched_features": []},
            "interpretation": {
                "why_it_matters": {
                    "text": "косвенно",
                    "claim_type": "ai_inference",
                    "citations": ["user_bank"],
                },
                "risks": [{
                    "text": "Стоимость фондирования не снизится.",
                    "claim_type": "bank_analytics",
                    "citations": ["ana_002"],
                }],
                "opportunities": [],
                "actions": [],
            },
            "bank_perspective": {"analysis": "Ставка сохранится до конца квартала."},
            "ai_summary": {"text": "косвенно", "model": "m", "disclaimer": "d"},
            "sources": [{"id": "user_bank", "type": "news", "title": "Футбол"}],
            "impact": {"type": "neutral", "amount_rub": None, "needs_data": True},
        },
    }
    detail = InsightDetail.model_validate(_normalize_insight_payload(payload, ctx))
    ids = [item.id for item in detail.insight.sources]
    assert ids.count("ana_001") == 1
    assert ids.count("ana_002") == 1
    by_id = {item.id: item for item in detail.insight.sources}
    assert by_id["ana_001"].type.value == "bank_analytics"
    assert by_id["ana_001"].title == rate.title
    assert by_id["ana_002"].type.value == "bank_analytics"
    assert by_id["ana_002"].title == tactics.title
    assert detail.insight.interpretation.risks[0].citations == ["ana_002"]
    assert detail.insight.bank_perspective is not None
    assert detail.insight.bank_perspective.source_title == rate.title