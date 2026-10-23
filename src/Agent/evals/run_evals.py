"""Харнесс оценки качества промптов и агентной логики.

Использование:
    python -m evals.run_evals                    # mock (0 ₽), регрессия
    python -m evals.run_evals --real             # реальные LLM
    python -m evals.run_evals --real --cases syn1_rate,syn1_oil
    python -m evals.run_evals --real --save-report --max-cost 50
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from agent.llm import LLMClient, MockLLMClient
from agent.runner import AgentError, AgentRunner
from schemas.insight import InsightDetail


HERE = Path(__file__).resolve().parent
CASES_PATH = HERE / "cases.json"
REPORTS_DIR = HERE / "reports"

# Порог: ниже — считаем новость нерелевантной для warning'а
LOW_SCORE_THRESHOLD = 0.4
# Порог: выше — считаем новость релевантной для warning'а об отсутствии аналитики
HIGH_SCORE_THRESHOLD = 0.5


# ---------- data classes ----------

@dataclass
class CaseResult:
    case_id: str
    client_id: str
    news_id: str
    passed: bool
    failures: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    status: str = ""
    relevance_score: float = 0.0
    matched_features: list[str] = field(default_factory=list)
    has_bank_perspective: bool = False
    traceability_ok: bool = True
    duration_ms: int = 0
    tokens_in: int = 0
    tokens_out: int = 0
    cost_rub: float = 0.0
    error: Optional[str] = None


@dataclass
class EvalReport:
    schema_version: str
    generated_at: str
    mode: str
    total_cases: int
    passed: int
    failed: int
    pass_rate: float
    aggregate: dict
    results: list[CaseResult]


# ---------- budget helpers ----------

def _get_budget_spent(runner: AgentRunner) -> float:
    """Возвращает потраченные ₽, если у llm есть BudgetTracker, иначе 0.0."""
    budget = getattr(runner.llm, "budget", None)
    if budget is None or not hasattr(budget, "status"):
        return 0.0
    try:
        return float(budget.status().get("spent_rub", 0.0))
    except Exception:
        return 0.0


# ---------- loading ----------

def load_cases(path: Path = CASES_PATH, only: Optional[set[str]] = None) -> list[dict]:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    cases = data["cases"]
    if only:
        cases = [c for c in cases if c["case_id"] in only]
    return cases


# ---------- evaluation ----------

def _check_traceability(detail: InsightDetail) -> bool:
    source_ids = {s.id for s in detail.insight.sources}
    sections = [
        detail.insight.interpretation.why_it_matters,
        *detail.insight.interpretation.risks,
        *detail.insight.interpretation.opportunities,
        *detail.insight.interpretation.actions,
    ]
    for section in sections:
        if not set(section.citations) <= source_ids:
            return False
    return True


def _evaluate_case(
    case: dict,
    detail: InsightDetail,
    runner: AgentRunner,
    duration_ms: int,
    cost_rub: float,
) -> CaseResult:
    exp = case.get("expectations", {})
    failures: list[str] = []
    warnings: list[str] = []

    score = detail.insight.relevance.score
    matched_features: list[str] = []
    if runner.last_ctx and runner.last_ctx.rank_result:
        matched_features = list(runner.last_ctx.rank_result.matched_features or [])

    if "min_relevance" in exp and score < exp["min_relevance"]:
        failures.append(f"score={score} < min_relevance={exp['min_relevance']}")
    if "max_relevance" in exp and score > exp["max_relevance"]:
        failures.append(f"score={score} > max_relevance={exp['max_relevance']}")

    expected_features = set(exp.get("expected_features_subset") or [])
    missing = expected_features - set(matched_features)
    if missing:
        failures.append(f"missing_features={sorted(missing)} (actual={matched_features})")

    has_bank = detail.insight.bank_perspective is not None
    if exp.get("bank_perspective_required") is True and not has_bank:
        failures.append("bank_perspective required but null")
    if exp.get("bank_perspective_forbidden") is True and has_bank:
        failures.append("bank_perspective forbidden but present")

    # Soft warnings — сигнализируют о скрытых проблемах в пайплайне, не валят кейс
    if has_bank and score < LOW_SCORE_THRESHOLD:
        warnings.append(
            f"bank_perspective present on low-relevance news (score={score:.2f}): "
            "проверь порядок FETCH_ANALYTICS → RANK"
        )
    if (not has_bank) and score >= HIGH_SCORE_THRESHOLD:
        warnings.append(
            f"no bank perspective on relevant news (score={score:.2f}): "
            "в корпусе ЦМИ нет релевантного чанка"
        )

    traceability_ok = _check_traceability(detail)
    if not traceability_ok:
        failures.append("traceability: citation id not in sources")

    tokens_in = 0
    tokens_out = 0
    for step in (runner.last_ctx.trace if runner.last_ctx else []):
        if step.llm_usage:
            tokens_in += int(step.llm_usage.get("input_tokens") or 0)
            tokens_out += int(step.llm_usage.get("output_tokens") or 0)

    return CaseResult(
        case_id=case["case_id"],
        client_id=case["client_id"],
        news_id=case["news_id"],
        passed=not failures,
        failures=failures,
        warnings=warnings,
        status=detail.status.value,
        relevance_score=score,
        matched_features=matched_features,
        has_bank_perspective=has_bank,
        traceability_ok=traceability_ok,
        duration_ms=duration_ms,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        cost_rub=cost_rub,
    )


async def run_all(
    runner: AgentRunner,
    cases: list[dict],
    max_cost_rub: Optional[float] = None,
    save_insights: bool = False,
) -> EvalReport:
    results: list[CaseResult] = []
    aborted = False

    for case in cases:
        if max_cost_rub is not None and _get_budget_spent(runner) > max_cost_rub:
            aborted = True
            break

        t0 = datetime.now(timezone.utc)
        spent_before = _get_budget_spent(runner)
        try:
            detail = await runner.run(client_id=case["client_id"], news_id=case["news_id"])
        except AgentError as exc:
            results.append(CaseResult(
                case_id=case["case_id"],
                client_id=case["client_id"],
                news_id=case["news_id"],
                passed=False,
                failures=[f"AgentError: {exc}"],
                error=str(exc),
            ))
            continue
        except Exception as exc:  # noqa: BLE001
            results.append(CaseResult(
                case_id=case["case_id"],
                client_id=case["client_id"],
                news_id=case["news_id"],
                passed=False,
                failures=[f"Unhandled: {type(exc).__name__}: {exc}"],
                error=f"{type(exc).__name__}: {exc}",
            ))
            continue

        duration_ms = int((datetime.now(timezone.utc) - t0).total_seconds() * 1000)
        spent_after = _get_budget_spent(runner)
        cost_delta = max(0.0, spent_after - spent_before)

        if save_insights:
            insights_dir = REPORTS_DIR.parent / "insights"
            insights_dir.mkdir(parents=True, exist_ok=True)
            out_path = insights_dir / f"{case['case_id']}.json"
            with open(out_path, "w", encoding="utf-8") as f:
                f.write(detail.model_dump_json(indent=2))

        result = _evaluate_case(case, detail, runner, duration_ms, cost_delta)
        results.append(result)

    passed = sum(1 for r in results if r.passed)
    total = len(results)
    aggregate = _aggregate(results)
    if aborted:
        aggregate["aborted_by_max_cost"] = True

    return EvalReport(
        schema_version="1.0.0",
        generated_at=datetime.now(timezone.utc).isoformat(),
        mode="real" if not isinstance(runner.llm, MockLLMClient) else "mock",
        total_cases=total,
        passed=passed,
        failed=total - passed,
        pass_rate=round(passed / total, 4) if total else 0.0,
        aggregate=aggregate,
        results=results,
    )


def _aggregate(results: list[CaseResult]) -> dict:
    if not results:
        return {}
    scores = [r.relevance_score for r in results]
    costs = [r.cost_rub for r in results]
    return {
        "avg_relevance_score": round(sum(scores) / len(scores), 4),
        "bank_perspective_rate": round(
            sum(1 for r in results if r.has_bank_perspective) / len(results), 4
        ),
        "traceability_rate": round(
            sum(1 for r in results if r.traceability_ok) / len(results), 4
        ),
        "avg_duration_ms": int(sum(r.duration_ms for r in results) / len(results)),
        "total_tokens_in": sum(r.tokens_in for r in results),
        "total_tokens_out": sum(r.tokens_out for r in results),
        "total_cost_rub": round(sum(costs), 6),
        "avg_cost_per_case_rub": round(sum(costs) / len(results), 6),
        "error_rate": round(sum(1 for r in results if r.error) / len(results), 4),
        "warnings_count": sum(len(r.warnings) for r in results),
        "gaps_no_bank_analytics": sorted({
            r.case_id for r in results
            if any("no bank perspective" in w for w in r.warnings)
        }),
    }


# ---------- report I/O ----------

def save_report(report: EvalReport, out_dir: Path = REPORTS_DIR) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%S")
    path = out_dir / f"{ts}_{report.mode}.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(asdict(report), f, ensure_ascii=False, indent=2)
    return path


def print_report(report: EvalReport) -> None:
    print(f"\n=== Eval report [{report.mode}] ===")
    print(f"Cases: {report.total_cases} | Passed: {report.passed} | Failed: {report.failed}")
    print(f"Pass rate: {report.pass_rate * 100:.1f}%")
    agg = report.aggregate
    print(
        f"Avg relevance: {agg.get('avg_relevance_score')} | "
        f"Bank perspective: {agg.get('bank_perspective_rate')} | "
        f"Traceability: {agg.get('traceability_rate')}"
    )
    print(
        f"Avg time: {agg.get('avg_duration_ms')} ms | "
        f"Tokens: {agg.get('total_tokens_in')} in / {agg.get('total_tokens_out')} out | "
        f"Cost: {agg.get('total_cost_rub', 0.0):.4f} ₽"
    )
    if agg.get("warnings_count"):
        print(f"Warnings: {agg['warnings_count']}")
    if agg.get("aborted_by_max_cost"):
        print("!!! Прогон остановлен по --max-cost")
    gaps = agg.get("gaps_no_bank_analytics") or []
    if gaps:
        print(f"\n=== Пробелы в корпусе ЦМИ (нет аналитики банка для релевантных новостей) ===")
        print(f"    {len(gaps)} кейсов: {', '.join(gaps)}")
        print("    -> кандидаты на дополнение analytics.json")
    print("\nPer-case:")
    for r in report.results:
        mark = "PASS" if r.passed else "FAIL"
        print(
            f"  [{mark}] {r.case_id:18s} score={r.relevance_score:.2f} "
            f"status={r.status:8s} bank={r.has_bank_perspective} "
            f"cost={r.cost_rub:.4f}₽"
        )
        for f in r.failures:
            print(f"    ! {f}")
        for w in r.warnings:
            print(f"    ~ {w}")


# ---------- CLI ----------

def _build_runner(real: bool) -> AgentRunner:
    if real:
        from agent.llm_real import RealLLMClient
        llm: LLMClient = RealLLMClient()
        return AgentRunner(llm=llm)
    return AgentRunner(llm=MockLLMClient())


async def _amain(real: bool, save: bool, only: Optional[set[str]], max_cost: float, save_insights: bool = False) -> int:
    runner = _build_runner(real)
    try:
        cases = load_cases(only=only)
        if not cases:
            print(f"Кейсы не найдены по фильтру: {only}")
            return 2
        report = await run_all(runner, cases, max_cost_rub=max_cost, save_insights=save_insights)
        print_report(report)
        if save:
            print(f"\nReport saved: {save_report(report)}")
        return 0 if report.pass_rate >= 0.9 and not report.aggregate.get("aborted_by_max_cost") else 1
    finally:
        if hasattr(runner.llm, "aclose"):
            await runner.llm.aclose()


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Eval harness for Alfa hack agent")
    parser.add_argument("--real", action="store_true", help="use RealLLMClient (requires env)")
    parser.add_argument("--save-report", action="store_true", help="persist JSON report")
    parser.add_argument("--cases", type=str, default=None,
                        help="Comma-separated case_ids, e.g. syn1_rate,syn1_oil")
    parser.add_argument("--max-cost", type=float, default=200.0,
                        help="Abort if accumulated cost > N rub (default 200)")
    parser.add_argument("--save-insights", action="store_true",
                        help="Persist full InsightDetail per case to evals/insights/")
    args = parser.parse_args(argv)
    only = set(args.cases.split(",")) if args.cases else None
    return asyncio.run(_amain(real=args.real, save=args.save_report,
                              only=only, max_cost=args.max_cost,
                              save_insights=args.save_insights))


if __name__ == "__main__":
    sys.exit(main())