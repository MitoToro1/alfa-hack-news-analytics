import asyncio
import json

import pytest

from agent.llm import MockLLMClient
from agent.runner import AgentRunner
from evals.run_evals import (
    EvalReport,
    load_cases,
    run_all,
    save_report,
)


def _run(coro):
    return asyncio.run(coro)


def test_cases_file_loads():
    cases = load_cases()
    assert len(cases) >= 10
    required = {"case_id", "client_id", "news_id", "expectations"}
    for c in cases:
        assert required <= set(c.keys())
    ids = [c["case_id"] for c in cases]
    assert len(ids) == len(set(ids)), "case_id должны быть уникальны"


def test_load_cases_filter():
    only = {"syn1_rate", "syn3_tax"}
    cases = load_cases(only=only)
    assert {c["case_id"] for c in cases} == only


def test_evals_smoke_on_mock():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    cases = load_cases()
    report = _run(run_all(runner, cases))

    assert isinstance(report, EvalReport)
    assert report.mode == "mock"
    assert report.total_cases == len(cases)
    assert report.passed + report.failed == report.total_cases
    assert 0.0 <= report.pass_rate <= 1.0
    assert report.pass_rate >= 0.9, (
        f"Mock должен проходить >=90% кейсов, "
        f"получено {report.pass_rate}. Провалы: "
        f"{[r.case_id for r in report.results if not r.passed]}"
    )

    for key in (
        "avg_relevance_score", "bank_perspective_rate", "traceability_rate",
        "avg_duration_ms", "total_tokens_in", "total_tokens_out",
        "total_cost_rub", "avg_cost_per_case_rub", "error_rate", "warnings_count",
    ):
        assert key in report.aggregate


def test_evals_known_good_cases_pass():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    report = _run(run_all(runner, load_cases()))
    by_id = {r.case_id: r for r in report.results}

    r = by_id["syn1_rate"]
    assert r.passed, r.failures
    assert r.relevance_score >= 0.6
    assert r.has_bank_perspective is True
    assert "CL_PRODUCT_LOA_MARK" in r.matched_features
    assert r.traceability_ok

    r = by_id["syn3_tax"]
    assert r.passed, r.failures
    assert r.has_bank_perspective is False
    assert r.status == "partial"

    r = by_id["syn2_rate"]
    assert r.passed, r.failures
    assert r.relevance_score >= 0.6
    assert "CL_PRODUCT_GAR_MARK" in r.matched_features

    r = by_id["syn2_sanctions"]
    assert r.passed, r.failures
    assert "FTS_FLAG" in r.matched_features


def test_warnings_for_pipeline_signals():
    """Warning'и должны подниматься для граничных случаев, не валяя кейс."""
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    report = _run(run_all(runner, load_cases()))
    by_id = {r.case_id: r for r in report.results}

    # bank=True при score<0.4 → warning
    r = by_id["syn1_gold"]
    assert r.passed
    assert any("low-relevance" in w for w in r.warnings), r.warnings

    # bank=False при score>=0.5 → warning
    r = by_id["syn1_ruble"]
    assert r.passed
    assert any("no bank perspective" in w for w in r.warnings), r.warnings


def test_mock_cost_is_zero():
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    report = _run(run_all(runner, load_cases()))
    assert report.aggregate["total_cost_rub"] == 0.0
    for r in report.results:
        assert r.cost_rub == 0.0


def test_save_report_writes_json(tmp_path):
    llm = MockLLMClient()
    runner = AgentRunner(llm=llm)
    report = _run(run_all(runner, load_cases()))
    path = save_report(report, out_dir=tmp_path)
    assert path.exists()
    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["schema_version"] == "1.0.0"
    assert data["total_cases"] == report.total_cases
    assert len(data["results"]) == report.total_cases
    assert "total_cost_rub" in data["aggregate"]