import main as backend_main
from fastapi.testclient import TestClient


def _post(client, title, body):
    return client.post("/api/insights/arbitrary", json={"client_id": "SYN_1", "title": title, "body": body})


def test_arbitrary_rejects_too_long_without_agent(monkeypatch):
    def boom():
        raise AssertionError("agent must not be called")

    with TestClient(backend_main.app) as client:
        monkeypatch.setattr(backend_main, "_get_runner", boom)
        r = _post(client, "t", "x" * 20_001)
        assert r.status_code == 422
        assert "Текст длиннее" in r.json()["detail"]
        r = _post(client, "t" * 501, "body")
        assert r.status_code == 422
        assert "Заголовок длиннее" in r.json()["detail"]
