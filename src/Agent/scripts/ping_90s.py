import asyncio, os, time
import httpx

BASE = os.environ["LLM_BASE_URL"].rstrip("/")
KEY  = os.environ["LLM_API_KEY"]
MODEL = os.environ.get("LLM_MODEL_INTERPRET", "deepseek/deepseek-v4.1-flash")

print(f"URL   : {BASE}/chat/completions")
print(f"Model : {MODEL}")
print(f"Key   : {KEY[:8]}...{KEY[-4:]}")
print(f"Timeout: 90s (проверяем cold start)\n")

async def ping(url, timeout):
    payload = {"model": MODEL, "messages": [{"role": "user", "content": "Ответь строго: ok"}], "temperature": 0, "max_tokens": 16}
    headers = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    t0 = time.time()
    try:
        async with httpx.AsyncClient(timeout=timeout) as c:
            r = await c.post(url, json=payload, headers=headers)
        print(f"  status={r.status_code}  elapsed={time.time()-t0:.2f}s")
        print(f"  body[:300]={r.text[:300]!r}")
        return r.status_code < 500
    except httpx.TimeoutException:
        print(f"  TIMEOUT after {time.time()-t0:.2f}s")
        return False
    except Exception as e:
        print(f"  EXC after {time.time()-t0:.2f}s: {type(e).__name__}: {e}")
        return False

async def main():
    ok = await ping(f"{BASE}/chat/completions", timeout=90.0)
    if not ok:
        print("\n[!] Даже 90s не хватило. Проверяем alt-путь без /v1...")
        alt = BASE.replace("/v1", "") + "/chat/completions"
        ok = await ping(alt, timeout=90.0)
    if ok:
        print("\n[OK] Сеть работает — можно запускать evals --real")
        return 0
    print("\n[FAIL] Endpoint недоступен и после 90s. Скорее всего Railway заблокирован в РФ.")
    print("Варианты: (1) включить VPN; (2) попросить организаторов дать прокси/зеркало;")
    print("(3) использовать OpenRouter с ключом команды, если он принимается (обычно нет).")
    return 1

raise SystemExit(asyncio.run(main()))
