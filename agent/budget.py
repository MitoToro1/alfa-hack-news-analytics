from __future__ import annotations

import json
import os
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional


DEFAULT_PRICES_RUB_PER_1K = {
    # model_id: (input_rub_per_1k, output_rub_per_1k) — подставь реальные тарифы провайдера
    # Имена без префикса (для обратной совместимости)
    "gemma-4-26b-a4b": (0.05, 0.10),
    "qwen3.6-35b-a3b": (0.30, 0.60),
    "glm-5.3-flash": (0.20, 0.40),
    "deepseek-v4.1-flash": (0.15, 0.30),
    "kimi-k2.6": (0.50, 1.00),
    # Официальные имена с префиксом провайдера (из инструкции организаторов)
    "google/gemma-4-26b-a4b-it": (0.05, 0.10),
    "qwen/qwen3.6-35b-a3b": (0.30, 0.60),
    "z-ai/glm-5.3-flash": (0.20, 0.40),
    "deepseek/deepseek-v4.1-flash": (0.15, 0.30),
    "moonshotai/kimi-k2.6": (0.50, 1.00),
    "mock-llm": (0.0, 0.0),
}


def _today() -> str:
    return date.today().isoformat()


class BudgetExceeded(Exception):
    def __init__(self, spent: float, limit: float, estimated: float):
        super().__init__(
            f"Дневной бюджет будет превышен: потрачено {spent:.4f} ₽, "
            f"прогноз {estimated:.4f} ₽, лимит {limit:.2f} ₽"
        )
        self.spent = spent
        self.limit = limit
        self.estimated = estimated


class BudgetTracker:
    def __init__(
        self,
        path: str | os.PathLike | None = None,
        daily_limit_rub: float | None = None,
        prices: dict[str, tuple[float, float]] | None = None,
    ):
        self.path = Path(path or os.environ.get("LLM_BUDGET_PATH", ".budget.json"))
        if daily_limit_rub is not None:
            self.daily_limit_rub = float(daily_limit_rub)
        else:
            self.daily_limit_rub = float(os.environ.get("LLM_DAILY_BUDGET_RUB", "500"))
        self.prices = dict(prices or DEFAULT_PRICES_RUB_PER_1K)

    # ---------- file io ----------

    def _empty(self) -> dict:
        return {"date": _today(), "spent_rub": 0.0, "requests": []}

    def _load(self) -> dict:
        if not self.path.exists():
            return self._empty()
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except (json.JSONDecodeError, OSError):
            return self._empty()
        if data.get("date") != _today():
            return self._empty()
        data.setdefault("spent_rub", 0.0)
        data.setdefault("requests", [])
        return data

    def _save(self, data: dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(self.path.suffix + ".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        tmp.replace(self.path)

    # ---------- pricing ----------

    def cost(self, model: str, tokens_in: int, tokens_out: int) -> float:
        p_in, p_out = self.prices.get(model, (0.5, 0.5))
        return (tokens_in / 1000.0) * p_in + (tokens_out / 1000.0) * p_out

    def check(self, model: str, tokens_in_estimate: int, tokens_out_estimate: int) -> None:
        data = self._load()
        estimated = self.cost(model, tokens_in_estimate, tokens_out_estimate)
        if data["spent_rub"] + estimated > self.daily_limit_rub:
            raise BudgetExceeded(data["spent_rub"], self.daily_limit_rub, estimated)

    def record(
        self,
        model: str,
        tokens_in: int,
        tokens_out: int,
        purpose: str,
    ) -> float:
        data = self._load()
        c = self.cost(model, tokens_in, tokens_out)
        data["spent_rub"] = round(data["spent_rub"] + c, 6)
        data["requests"].append(
            {
                "ts": datetime.now(timezone.utc).isoformat(),
                "model": model,
                "purpose": purpose,
                "tokens_in": tokens_in,
                "tokens_out": tokens_out,
                "cost_rub": round(c, 6),
            }
        )
        self._save(data)
        return c

    def status(self) -> dict:
        data = self._load()
        return {
            "date": data["date"],
            "spent_rub": data["spent_rub"],
            "remaining_rub": round(self.daily_limit_rub - data["spent_rub"], 6),
            "daily_limit_rub": self.daily_limit_rub,
            "requests_count": len(data["requests"]),
        }