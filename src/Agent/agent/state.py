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


@dataclass
class TraceStep:
    state: AgentState
    started_at: datetime
    duration_ms: int
    summary: str
    result_status: str = "ok"
    tools_called: list[str] = field(default_factory=list)
    llm_usage: dict = field(default_factory=dict)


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