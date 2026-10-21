"""Быстрый диагностический пинг провайдера LLM. Не использует наш клиент."""
from __future__ import annotations

import asyncio
import json
import os
import sys
import time

import httpx


def _print_env() -> None:
    base = os.environ.get("LLM_BASE_URL")
    key = os.environ.get("LLM_API_KEY")
    print("LLM_BASE_URL:", base or "<не задан>")
    print("LLM_API_KEY :", (key[:8] + "..." + key[-4:]) if key and len(key) > 12 else ("<задан>" if key else "<не задан>"))
    print("LLM_VERBOSE :", os.environ.get("LLM_VERBOSE", "0"))


async def _direct(url: str, key: str, model: str, timeout: float) -> bool:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "Ответь строго: ok"}],
        "temperature": 0.0,
        "max_tokens": 16,
    }
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    t0 = time.time()
    try:
        async with httpx.AsyncClient(timeout=timeout) as c:
            r = await c.post(url, json=payload, headers=headers)
        dt = time.time() - t0
        print(f"  status={r.status_code}  elapsed={dt:.2f}s")
        body = r.text or ""
        print(f"  body[:400]={body[:400]!r}")
        return 200 <= r.status_code < 300
    except httpx.TimeoutException as e:
        dt = time.time() - t0
        print(f"  TIMEOUT after {dt:.2f}s: {e}")
        return False
    except Exception as e:  # noqa: BLE001
        dt = time.time() - t0
        print(f"  EXC after {dt:.2f}s: {type(e).__name__}: {e}")
        return False


async def main() -> int:
    _print_env()
    base = os.environ.get("LLM_BASE_URL")
    key = os.environ.get("LLM_API_KEY")
    if not base or not key:
        print("ОШИБКА: LLM_BASE_URL / LLM_API_KEY не заданы")
        return 2

    model = os.environ.get("LLM_MODEL_CHECK", "google/gemma-4-26b-a4b-it")
    print(f"\nModel для проверки: {model}")
    print("Timeout на попытку: 15s\n")

    base = base.rstrip("/")
    candidates = [f"{base}/chat/completions"]
    if "/v1" not in base:
        candidates.append(f"{base}/v1/chat/completions")

    for url in candidates:
        print(f"[direct] POST {url}")
        ok = await _direct(url, key, model, timeout=15.0)
        if ok:
            print(f"[direct] OK via {url}\n")
            break
        print(f"[direct] FAIL via {url}\n")
    else:
        print("Все прямые попытки не удались — проблема на стороне провайдера/сети.")
        return 1

    print("[RealLLMClient] 1 вызов с коротким таймаутом (30s)…")
    from agent.budget import BudgetTracker
    from agent.llm_real import RealLLMClient

    budget = BudgetTracker(path=os.environ.get("LLM_BUDGET_PATH", ".budget.json"), daily_limit_rub=500)
    client = RealLLMClient(
        base_url=base,
        api_key=key,
        budget=budget,
        timeout=30.0,
        max_retries=1,
        retry_backoff_base=0.5,
        retry_jitter=0.0,
    )
    t0 = time.time()
    try:
        content, usage = await client.complete(
            system='Ты — тест. Ответь строго JSON: {"ok": true}',
            user="ping",
            purpose="rank",
            ctx=None,
        )
        dt = time.time() - t0
        print(f"[RealLLMClient] OK in {dt:.2f}s")
        print(f"  usage={json.dumps(usage, ensure_ascii=False)}")
        print(f"  content[:200]={content[:200]!r}")
        print(f"  budget={budget.status()}")
        return 0
    except Exception as e:  # noqa: BLE001
        dt = time.time() - t0
        print(f"[RealLLMClient] FAIL after {dt:.2f}s: {type(e).__name__}: {e}")
        return 1
    finally:
        await client.aclose()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))