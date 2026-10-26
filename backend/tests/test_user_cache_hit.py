import main as backend_main
from fastapi.testclient import TestClient


def test_bare_user_news_id_hits_cache_without_agent(monkeypatch):
    iid = "ins_SYN_1_user_cachetest"
    full = {"status": "ok", "insight": {"insight_id": iid, "client_context": {"client_id": "SYN_1"}}}

    def boom():
        raise AssertionError("agent must not be called")

    try:
        with TestClient(backend_main.app) as client:
            backend_main._cache[iid] = {"full": full, "trace": [], "source": "arbitrary"}
            monkeypatch.setattr(backend_main, "_get_runner", boom)
            r = client.get("/api/insights/SYN_1/user_cachetest")
            assert r.status_code == 200
            assert r.json()["insight"]["insight_id"] == iid
    finally:
        backend_main._cache.pop(iid, None)
