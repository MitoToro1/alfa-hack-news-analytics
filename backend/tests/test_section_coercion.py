from datetime import datetime, timezone
from types import SimpleNamespace

from agent.runner import _coerce_section_list, _normalize_insight_payload
from agent.state import AgentContext
from schemas.insight import InsightDetail


def _ctx():
    published = datetime.now(timezone.utc)
    news = SimpleNamespace(news_id="user_x", title="Fresh news", summary="Summary",
                           body="Body.", url=None, published_at=published, keywords=[])
    profile = SimpleNamespace(client_id="SYN_1", company_name="Company", industry="Retail",
                              products=["loan"], revenue_rub=1, region="Moscow", fts_flag=False,
                              fts_country=None, loan_portfolio_rub=0,
                              loan_floating_rate_share=0, deposit_balance_rub=0)
    ctx = AgentContext(client_id="SYN_1", news_id="user_x")
    ctx.news = news
    ctx.profile = profile
    return ctx, published


def test_coerce_section_list_strings():
    out = _coerce_section_list(["Risk A", "", {"text": "B", "claim_type": "fact"}, None])
    assert out[0] == {"text": "Risk A", "claim_type": "ai_inference", "citations": []}
    assert out[1]["text"] == "B"
    assert len(out) == 2
    assert _coerce_section_list("single")[0]["text"] == "single"
    assert _coerce_section_list(None) == []


def test_string_risks_validate():
    ctx, published = _ctx()
    payload = {
        "status": "ok",
        "insight": {
            "event": {"event_id": "user_x", "title": "Fresh news", "source_type": "external_news",
                      "published_at": published.isoformat(), "summary": "Summary", "key_facts": []},
            "relevance": {"score": 0.6, "reasoning": "r", "matched_features": []},
            "interpretation": {
                "why_it_matters": "Plain string why",
                "risks": ["Risk one", "Risk two"],
                "opportunities": "One opportunity",
                "actions": [{"action": "Do X", "owner": "CFO"}, "Do Y"],
            },
            "ai_summary": {"text": "s", "model": "m", "disclaimer": "d"},
        },
    }
    detail = InsightDetail.model_validate(_normalize_insight_payload(payload, ctx))
    interp = detail.insight.interpretation
    assert interp.why_it_matters.text == "Plain string why"
    assert [r.text for r in interp.risks] == ["Risk one", "Risk two"]
    assert interp.opportunities[0].text == "One opportunity"
    assert len(interp.actions) == 2 and interp.actions[1].text == "Do Y"


def test_object_fields_and_client_sources_coerced():
    ctx, published = _ctx()
    payload = {
        "status": "ok",
        "insight": {
            "event": {"event_id": "user_x", "title": "Fresh news", "source_type": "external_news",
                      "published_at": published.isoformat(), "summary": "Summary", "key_facts": []},
            "relevance": {"score": 0.5, "reasoning": {"text": "why relevant"}, "matched_features": []},
            "interpretation": {"why_it_matters": {"text": "w", "claim_type": "fact", "citations": []},
                               "risks": [], "opportunities": [], "actions": []},
            "bank_perspective": {"analysis": {"text": "Bank view", "citations": ["ana_002"]}},
            "ai_summary": "short summary",
            "sources": [{"id": "SYN_1", "type": "news", "title": "client"},
                        {"id": "src_ok", "type": "news", "title": "Real"}],
        },
    }
    detail = InsightDetail.model_validate(_normalize_insight_payload(payload, ctx))
    ins = detail.insight
    assert ins.bank_perspective.analysis == "Bank view"
    assert ins.relevance.reasoning == "why relevant"
    assert ins.ai_summary.text == "short summary"
    ids = [s.id for s in ins.sources]
    assert "SYN_1" not in ids and "src_ok" in ids and "user_x" in ids


def test_interpret_retries_once_on_bad_shape():
    import asyncio
    from agent.llm import MockLLMClient
    from agent.runner import AgentRunner

    class FlakyLLM(MockLLMClient):
        calls = 0

        async def complete(self, *args, **kwargs):
            purpose = kwargs.get("purpose")
            if purpose == "interpret" and FlakyLLM.calls == 0:
                FlakyLLM.calls += 1
                return "not json at all", None
            return await super().complete(*args, **kwargs)

    runner = AgentRunner(llm=FlakyLLM())
    detail = asyncio.run(runner.run(client_id="SYN_1", news_id="news_001"))
    assert detail is not None and FlakyLLM.calls == 1


def test_client_profile_source_type_is_client_data():
    ctx, published = _ctx()
    payload = {
        "status": "ok",
        "insight": {
            "event": {"event_id": "user_x", "title": "Fresh news", "source_type": "external_news",
                      "published_at": published.isoformat(), "summary": "Summary", "key_facts": []},
            "relevance": {"score": 0.5, "reasoning": "r", "matched_features": []},
            "interpretation": {"why_it_matters": "w", "risks": [], "opportunities": [], "actions": []},
            "ai_summary": {"text": "s", "model": "m", "disclaimer": "d"},
            "sources": [{"id": "prof_1", "type": "client_profile", "title": "Profile"}],
        },
    }
    detail = InsightDetail.model_validate(_normalize_insight_payload(payload, ctx))
    types = {s.id: s.type for s in detail.insight.sources}
    assert types["prof_1"] == "client_data"
