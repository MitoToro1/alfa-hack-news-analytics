from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional


class AgentState(str, Enum):
    LOAD_NEWS = "load_news"
    PLAN = "plan"
    FETCH_PROFILE = "fetch_profile"
    FETCH_ANALYTICS = "fetch_analytics"
    RANK = "rank"
    INTERPRET = "interpret"
    CRITIC = "critic"
    DONE = "done"
    FAILED = "failed"


STATE_LABELS_RU: dict[str, str] = {
    "load_news": "Загрузка новости",
    "plan": "Планирование анализа",
    "fetch_profile": "Загрузка профиля клиента",
    "fetch_analytics": "Поиск аналитики Альфа-Банка",
    "rank": "Оценка релевантности",
    "interpret": "Формирование инсайта",
    "critic": "Самопроверка",
    "done": "Готово",
    "failed": "Ошибка",
}

STATE_ICONS: dict[str, str] = {
    "load_news": "inbox",
    "plan": "compass",
    "fetch_profile": "building",
    "fetch_analytics": "library",
    "rank": "scales",
    "interpret": "brain",
    "critic": "search-check",
    "done": "check-circle",
    "failed": "alert-triangle",
}


@dataclass
class TraceStep:
    state: AgentState
    started_at: datetime
    duration_ms: int
    summary: str
    index: int = 0
    label_ru: str = ""
    icon: str = ""
    result_status: str = "ok"
    tools_called: list[str] = field(default_factory=list)
    llm_usage: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "index": self.index,
            "state": self.state.value,
            "label_ru": self.label_ru or STATE_LABELS_RU.get(self.state.value, self.state.value),
            "icon": self.icon or STATE_ICONS.get(self.state.value, "circle"),
            "started_at": self.started_at.isoformat(),
            "duration_ms": self.duration_ms,
            "summary": self.summary,
            "result_status": self.result_status,
            "tools_called": list(self.tools_called),
            "llm_usage": dict(self.llm_usage),
        }


@dataclass
class AgentContext:
    client_id: str
    news_id: str
    state: AgentState = AgentState.LOAD_NEWS

    plan: Optional[Any] = None
    profile: Optional[Any] = None
    counterparties: list = field(default_factory=list)
    news: Optional[Any] = None
    analytics: list = field(default_factory=list)
    rank_result: Optional[Any] = None
    insight: Optional[Any] = None

    trace: list[TraceStep] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    retries: dict[str, int] = field(default_factory=dict)