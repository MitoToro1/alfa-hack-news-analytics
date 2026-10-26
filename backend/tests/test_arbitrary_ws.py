import main as backend_main
from fastapi.testclient import TestClient


def test_arbitrary_whitespace_only_is_russian_422():
    with TestClient(backend_main.app) as client:
        r = client.post("/api/insights/arbitrary", json={"client_id": "SYN_1", "title": "   ", "body": "\n\t"})
        assert r.status_code == 422
        assert r.json()["detail"] == "Нужны заголовок и текст новости."
