import main as backend_main
from agent.budget import BudgetExceeded
from agent.runner import AgentError
from fastapi.testclient import TestClient


class _Runner:
    async def run_arbitrary(self, **kwargs):
        try:
            raise BudgetExceeded(500.0, 500.0, 1.0)
        except BudgetExceeded as exc:
            raise AgentError("Agent failed at plan", None) from exc

    def get_trace(self):
        return []


def test_arbitrary_budget_exceeded_is_429(monkeypatch):
    with TestClient(backend_main.app) as client:
        monkeypatch.setattr(backend_main, "_get_runner", lambda: _Runner())
        r = client.post("/api/insights/arbitrary", json={"client_id": "SYN_1", "title": "t", "body": "b"})
        assert r.status_code == 429
        assert "лимит" in r.json()["detail"]
