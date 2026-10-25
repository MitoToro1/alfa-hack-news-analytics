import asyncio
import json

import httpx
import pytest

from agent import budget as budget_module
from agent.budget import BudgetExceeded, BudgetTracker
from agent.json_utils import extract_json
from agent.llm_real import RealLLMClient


def _run(coro):
    return asyncio.run(coro)


# ---------- extract_json ----------

def test_extract_json_plain():
    assert extract_json('{"a": 1}') == {"a": 1}


def test_extract_json_fence():
    text = "```json\n{\"a\": 1, \"b\": [1,2]}\n```"
    assert extract_json(text) == {"a": 1, "b": [1, 2]}


def test_extract_json_noise():
    text = "Вот результат анализа:\n{\"ok\": true}\nКонец."
    assert extract_json(text) == {"ok": True}


def test_extract_json_array_noise():
    text = "Нашёл: [{\"x\": 1}] надеюсь подойдёт"
    assert extract_json(text) == [{"x": 1}]


def test_extract_json_invalid():
    with pytest.raises(ValueError):
        extract_json("вообще не json")


# ---------- budget ----------

def test_budget_cost_math(tmp_path):
    b = BudgetTracker(path=tmp_path / "b.json", daily_limit_rub=500, prices={"m": (0.5, 1.0)})
    # 2000 in * 0.5/1000 + 1000 out * 1.0/1000 = 1.0 + 1.0 = 2.0
    assert b.cost("m", 2000, 1000) == pytest.approx(2.0)


def test_budget_record_and_status(tmp_path):
    b = BudgetTracker(path=tmp_path / "b.json", daily_limit_rub=500, prices={"m": (0.5, 1.0)})
    b.record("m", 1000, 500, purpose="rank")
    status = b.status()
    assert status["spent_rub"] == pytest.approx(1.0)
    assert status["remaining_rub"] == pytest.approx(499.0)
    assert status["requests_count"] == 1


def test_budget_exceeded(tmp_path):
    b = BudgetTracker(path=tmp_path / "b.json", daily_limit_rub=0.001, prices={"m": (1.0, 1.0)})
    with pytest.raises(BudgetExceeded):
        b.check("m", tokens_in_estimate=1000, tokens_out_estimate=1000)


def test_budget_resets_next_day(tmp_path, monkeypatch):
    path = tmp_path / "b.json"
    b = BudgetTracker(path=path, daily_limit_rub=500, prices={"m": (1.0, 1.0)})

    monkeypatch.setattr(budget_module, "_today", lambda: "2020-01-01")
    b.record("m", 1000, 0, purpose="rank")
    assert b.status()["spent_rub"] > 0

    monkeypatch.setattr(budget_module, "_today", lambda: "2020-01-02")
    assert b.status()["spent_rub"] == 0.0
    assert b.status()["requests_count"] == 0


# ---------- RealLLMClient ----------

def _make_client(tmp_path, handler, **kwargs):
    transport = httpx.MockTransport(handler)
    async_client = httpx.AsyncClient(transport=transport)
    budget = BudgetTracker(
        path=tmp_path / "b.json",
        daily_limit_rub=500,
        prices={m: (0.5, 1.0) for m in ["gemma-4-26b-a4b", "deepseek-v4.1-flash"]},
    )
    return RealLLMClient(
        base_url="http://test.local",
        api_key="test-key",
        budget=budget,
        client=async_client,
        retry_backoff_base=0.0,
        retry_jitter=0.0,
        model_per_purpose={
            "plan": "google/gemma-4-26b-a4b-it",
            "rank": "google/gemma-4-26b-a4b-it",
            "interpret": "deepseek/deepseek-v4.1-flash",
            "critic": "google/gemma-4-26b-a4b-it",
        },
        **kwargs,
    )


def _ok_response(content='{"ok": true}', prompt_tokens=100, completion_tokens=50):
    return httpx.Response(
        200,
        json={
            "choices": [{"message": {"content": content}}],
            "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens},
        },
    )


def test_real_llm_success_records_budget(tmp_path):
    calls = []

    def handler(request):
        calls.append(1)
        return _ok_response()

    client = _make_client(tmp_path, handler)
    content, usage = _run(client.complete(system="s", user="u", purpose="rank", ctx=None))

    assert content == '{"ok": true}'
    assert usage["purpose"] == "rank"
    assert usage["model"] == "google/gemma-4-26b-a4b-it"
    assert usage["attempt"] == 1
    assert client.budget.status()["spent_rub"] > 0
    assert len(calls) == 1


def test_real_llm_retry_on_503(tmp_path):
    calls = []

    def handler(request):
        calls.append(1)
        if len(calls) <= 2:
            return httpx.Response(503, json={"error": "busy"})
        return _ok_response()

    client = _make_client(tmp_path, handler)
    content, usage = _run(client.complete(system="s", user="u", purpose="rank", ctx=None))
    assert content == '{"ok": true}'
    assert usage["attempt"] == 3
    assert len(calls) == 3


def test_real_llm_no_retry_on_401(tmp_path):
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(401, json={"error": "unauthorized"})

    client = _make_client(tmp_path, handler)
    with pytest.raises(httpx.HTTPStatusError):
        _run(client.complete(system="s", user="u", purpose="rank", ctx=None))
    assert len(calls) == 1


def test_real_llm_per_purpose_model(tmp_path):
    seen_models = []

    def handler(request):
        payload = json.loads(request.content)
        seen_models.append(payload["model"])
        return _ok_response()

    client = _make_client(tmp_path, handler)
    _run(client.complete(system="s", user="u", purpose="interpret", ctx=None))
    _run(client.complete(system="s", user="u", purpose="rank", ctx=None))

    assert seen_models[0] == "deepseek/deepseek-v4.1-flash"
    assert seen_models[1] == "google/gemma-4-26b-a4b-it"


def test_real_llm_budget_exceeded_preflight(tmp_path):
    def handler(request):
        return _ok_response()

    transport = httpx.MockTransport(handler)
    async_client = httpx.AsyncClient(transport=transport)
    budget = BudgetTracker(
        path=tmp_path / "b.json",
        daily_limit_rub=0.0001,
        prices={"gemma-4-26b-a4b": (1.0, 1.0)},
    )
    client = RealLLMClient(
        base_url="http://test.local",
        api_key="k",
        budget=budget,
        client=async_client,
        retry_backoff_base=0.0,
        retry_jitter=0.0,
    )
    with pytest.raises(BudgetExceeded):
        _run(client.complete(system="s", user="u", purpose="rank", ctx=None))


def test_real_llm_runner_integration(tmp_path):
    """Сквозной прогон runner + RealLLMClient через MockTransport."""
    from agent.runner import AgentRunner

    def handler(request):
        payload = json.loads(request.content)
        system = payload["messages"][0]["content"]
        if "планировщик" in system:
            content = json.dumps(
                {
                    "plan_id": "p1",
                    "goal": "оценить",
                    "steps": [
                        {"step_id": 1, "tool": "get_company_profile", "args": {"client_id": "SYN_1"}, "purpose": "профиль"}
                    ],
                }
            )
        elif "ранжировщик" in system:
            content = json.dumps(
                {
                    "news_id": "news_001",
                    "score": 0.9,
                    "verdict": "relevant",
                    "reasoning": "кредит",
                    "matched_features": ["CL_PRODUCT_LOA_MARK"],
                }
            )
        elif "аналитик Альфа-Банка" in system:
            content = json.dumps(
                {
                    "schema_version": "1.0.0",
                    "status": "ok",
                    "generated_at": "2026-09-11T10:00:00+00:00",
                    "warnings": [],
                    "insight": {
                        "insight_id": "ins_1",
                        "client_context": {
                            "client_id": "SYN_1",
                            "company_name": "X",
                            "industry": "Y",
                            "products": ["Кредит"],
                        },
                        "event": {
                            "event_id": "news_001",
                            "title": "T",
                            "source_url": "u",
                            "source_type": "external_news",
                            "published_at": "2026-09-11T10:00:00+00:00",
                            "summary": "s",
                            "key_facts": ["f1"],
                        },
                        "relevance": {"score": 0.9, "reasoning": "r"},
                        "interpretation": {
                            "why_it_matters": {"text": "w", "claim_type": "ai_inference", "citations": ["src_1"]},
                            "risks": [],
                            "opportunities": [],
                            "actions": [],
                        },
                        "bank_perspective": {"analysis": "b"},
                        "ai_summary": {"text": "x", "model": "m", "disclaimer": "d"},
                        "sources": [
                            {
                                "id": "src_1",
                                "type": "news",
                                "title": "T",
                                "url": "u",
                                "published_at": "2026-09-11T10:00:00+00:00",
                                "snippet": "s",
                            }
                        ],
                    },
                }
            )
        elif "критик" in system.lower():
            content = json.dumps({"ok": True, "warnings": []})
        else:
            content = "{}"
        return _ok_response(content)

    transport = httpx.MockTransport(handler)
    async_client = httpx.AsyncClient(transport=transport)
    budget = BudgetTracker(
        path=tmp_path / "b.json",
        daily_limit_rub=500,
        prices={m: (0.5, 1.0) for m in ["gemma-4-26b-a4b", "deepseek-v4.1-flash"]},
    )
    llm = RealLLMClient(
        base_url="http://test.local",
        api_key="k",
        budget=budget,
        client=async_client,
        retry_backoff_base=0.0,
        retry_jitter=0.0,
        model_per_purpose={
            "plan": "google/gemma-4-26b-a4b-it",
            "rank": "google/gemma-4-26b-a4b-it",
            "interpret": "deepseek/deepseek-v4.1-flash",
            "critic": "google/gemma-4-26b-a4b-it",
        },
    )
    runner = AgentRunner(llm=llm)
    detail = _run(runner.run(client_id="SYN_1", news_id="news_001"))

    assert detail.insight.event.event_id == "news_001"
    assert budget.status()["requests_count"] == 4  # plan, rank, interpret, critic
    llm_states = [s for s in runner.last_ctx.trace if s.llm_usage]
    assert len(llm_states) == 4