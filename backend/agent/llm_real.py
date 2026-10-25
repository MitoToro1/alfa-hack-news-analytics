from __future__ import annotations

import asyncio
import os
import random
import sys
import time
from typing import TYPE_CHECKING, Optional

import httpx

from agent.budget import BudgetTracker
from agent.json_utils import extract_json  # noqa: F401  (re-exported for convenience)

if TYPE_CHECKING:
    from agent.state import AgentContext


RETRYABLE_STATUS = {408, 429, 500, 502, 503, 504}
DEFAULT_MODEL_PER_PURPOSE = {
    "plan": "google/gemma-4-26b-a4b-it",
    "rank": "google/gemma-4-26b-a4b-it",
    "interpret": "deepseek/deepseek-v4.1-flash",
    "critic": "google/gemma-4-26b-a4b-it",
    "chat": "google/gemma-4-26b-a4b-it",
}


class RealLLMClient:
    """OpenAI-compatible клиент с ретраями и дневным бюджет-контролем."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        budget: Optional[BudgetTracker] = None,
        model_per_purpose: Optional[dict[str, str]] = None,
        timeout: float = 30.0,
        max_retries: int = 3,
        retry_backoff_base: float = 1.0,
        retry_jitter: float = 0.5,
        use_json_mode: bool = True,
        temperature: float = 0.2,
        client: Optional[httpx.AsyncClient] = None,
    ):
        if base_url is None:
            base_url = os.environ.get("LLM_BASE_URL")
            if not base_url:
                raise RuntimeError("LLM_BASE_URL не задан (env или параметр)")
        if api_key is None:
            api_key = os.environ.get("LLM_API_KEY")
            if not api_key:
                raise RuntimeError("LLM_API_KEY не задан (env или параметр)")

        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.budget = budget or BudgetTracker()
        self.model_per_purpose = dict(
            model_per_purpose
            or {
                "plan": (os.environ.get("LLM_MODEL_PLAN") or DEFAULT_MODEL_PER_PURPOSE["plan"]),
                "rank": (os.environ.get("LLM_MODEL_RANK") or DEFAULT_MODEL_PER_PURPOSE["rank"]),
                "interpret": (os.environ.get("LLM_MODEL_INTERPRET") or DEFAULT_MODEL_PER_PURPOSE["interpret"]),
                "critic": (os.environ.get("LLM_MODEL_CRITIC") or DEFAULT_MODEL_PER_PURPOSE["critic"]),
                "chat": (os.environ.get("LLM_MODEL_CHAT") or DEFAULT_MODEL_PER_PURPOSE["chat"]),
            }
        )
        self.timeout = timeout
        self.max_retries = max_retries
        self.retry_backoff_base = retry_backoff_base
        self.retry_jitter = retry_jitter
        self.use_json_mode = use_json_mode
        self.verbose = os.environ.get("LLM_VERBOSE", "0") == "1"
        self.temperature = temperature
        self._client = client
        self._owns_client = client is None

    async def aclose(self) -> None:
        if self._owns_client and self._client is not None:
            await self._client.aclose()
            self._client = None

    async def __aenter__(self) -> "RealLLMClient":
        return self

    async def __aexit__(self, *exc) -> None:
        await self.aclose()

    # ---------- core ----------

    def _pick_model(self, purpose: str, explicit: str | None = None) -> str:
        # "mock-llm" — это дефолт AgentRunner; для реального клиента игнорируем,
        # берём модель из per_purpose/env.
        if explicit and explicit != "mock-llm":
            return explicit
        m = self.model_per_purpose.get(purpose) or DEFAULT_MODEL_PER_PURPOSE.get(purpose)
        if not m:
            m = "google/gemma-4-26b-a4b-it"
        return m

    
    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=self.timeout)
        return self._client

    async def _backoff(self, attempt: int) -> None:
        delay = min(self.retry_backoff_base * (2 ** attempt), 8.0)
        if self.retry_jitter > 0:
            delay += random.uniform(0, self.retry_jitter)
        await asyncio.sleep(delay)

    async def complete(
        self,
        *,
        system: str,
        user: str,
        model: Optional[str] = None,
        purpose: str,
        ctx: "AgentContext",
    ) -> tuple[str, dict]:
        chosen_model = self._pick_model(purpose, model)

        est_in = (len(system) + len(user)) // 3
        est_out = 512
        self.budget.check(chosen_model, est_in, est_out)

        payload: dict = {
            "model": chosen_model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": self.temperature,
        }
        # json_mode нужен для plan/rank/interpret/critic, но НЕ для chat (plain text)
        if self.use_json_mode and purpose != "chat":
            payload["response_format"] = {"type": "json_object"}

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        url = f"{self.base_url}/chat/completions"

        last_exc: Optional[Exception] = None
        for attempt in range(self.max_retries + 1):
            try:
                client = self._get_client()
                if self.verbose:
                    print(f"[LLM] attempt={attempt + 1} purpose={purpose} model={chosen_model} POST {url}", file=sys.stderr)
                _t0 = time.time()
                # interpret на DeepSeek может думать 60-90с — даём больше времени
                _req_timeout = 90.0 if purpose == "interpret" else self.timeout
                try:
                    resp = await client.post(url, json=payload, headers=headers, timeout=_req_timeout)
                except Exception as _exc:
                    if self.verbose:
                        print(f"[LLM] attempt={attempt + 1} EXC after {time.time() - _t0:.2f}s: {type(_exc).__name__}: {_exc}", file=sys.stderr)
                    raise
                if self.verbose:
                    print(f"[LLM] attempt={attempt + 1} status={resp.status_code} elapsed={time.time() - _t0:.2f}s", file=sys.stderr)

                if resp.status_code in RETRYABLE_STATUS and attempt < self.max_retries:
                    last_exc = httpx.HTTPStatusError(
                        f"retryable status {resp.status_code}",
                        request=resp.request,
                        response=resp,
                    )
                    await self._backoff(attempt)
                    continue

                resp.raise_for_status()
                data = resp.json()
                content = data["choices"][0]["message"]["content"]
                usage = data.get("usage") or {}
                tokens_in = int(usage.get("prompt_tokens") or est_in)
                tokens_out = int(usage.get("completion_tokens") or est_out)

                cost = self.budget.record(chosen_model, tokens_in, tokens_out, purpose)
                return content, {
                    "model": chosen_model,
                    "purpose": purpose,
                    "input_tokens": tokens_in,
                    "output_tokens": tokens_out,
                    "cost_rub": round(cost, 6),
                    "attempt": attempt + 1,
                }

            except httpx.HTTPStatusError as exc:
                if exc.response.status_code not in RETRYABLE_STATUS:
                    raise
                last_exc = exc
                if attempt < self.max_retries:
                    await self._backoff(attempt)
                    continue
                raise

            except httpx.RequestError as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    await self._backoff(attempt)
                    continue
                raise

        if last_exc is not None:
            raise last_exc
        raise RuntimeError("Unexpected: retry loop exited without result or exception")