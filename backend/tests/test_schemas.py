import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from schemas.insight import InsightCard, InsightDetail, Relevance
from schemas.plan import AgentPlan
from schemas.rank import RankResult


ROOT = Path(__file__).resolve().parent.parent


def _load_json(name: str):
    with open(ROOT / name, "r", encoding="utf-8") as f:
        return json.load(f)


def test_insight_detail_validates_mok_kartochki():
    data = _load_json("mok_kartochki.json")
    parsed = InsightDetail.model_validate(data)

    assert parsed.status.value == "ok"
    assert parsed.insight.insight_id == "ins_001"
    assert parsed.insight.bank_perspective is not None

    # три слоя истины
    why = parsed.insight.interpretation.why_it_matters
    assert why.claim_type.value == "ai_inference"
    risk_types = {r.claim_type.value for r in parsed.insight.interpretation.risks}
    assert "bank_analytics" in risk_types

    # трассируемость: все цитаты существуют в sources
    source_ids = {s.id for s in parsed.insight.sources}
    assert {"src_1", "src_2"} <= source_ids
    for section in [why, *parsed.insight.interpretation.risks,
                    *parsed.insight.interpretation.opportunities,
                    *parsed.insight.interpretation.actions]:
        assert set(section.citations) <= source_ids


def test_insight_cards_validate_mok_lenta():
    data = _load_json("mok_lenta.json")
    cards = [InsightCard.model_validate(item) for item in data]
    assert len(cards) == 2
    assert cards[0].has_bank_perspective is True
    assert 0.0 <= cards[0].relevance_score <= 1.0
    assert {c.source_type.value for c in cards} == {"external_news", "alfa_analytics"}


def test_rank_result_roundtrip():
    raw = {
        "news_id": "ins_001",
        "score": 0.92,
        "verdict": "relevant",
        "reasoning": "У компании есть кредитный портфель",
        "matched_features": ["CL_PRODUCT_LOA_MARK"],
    }
    parsed = RankResult.model_validate(raw)
    assert parsed.verdict.value == "relevant"
    assert parsed.score == 0.92


def test_plan_structure():
    raw = {
        "plan_id": "plan_001",
        "goal": "Оценить влияние новости на клиента SYN_1",
        "steps": [
            {"step_id": 1, "tool": "get_company_profile", "args": {"client_id": "SYN_1"}, "purpose": "получить профиль"},
            {"step_id": 2, "tool": "search_alfa_analytics", "args": {"query": "ключевая ставка"}, "purpose": "найти аналитику"},
        ],
    }
    plan = AgentPlan.model_validate(raw)
    assert len(plan.steps) == 2
    assert plan.steps[0].tool.value == "get_company_profile"


def test_relevance_score_bounds():
    with pytest.raises(ValidationError):
        Relevance(score=1.5, reasoning="x")
    with pytest.raises(ValidationError):
        Relevance(score=-0.1, reasoning="x")