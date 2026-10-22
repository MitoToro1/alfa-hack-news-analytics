from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class LLMUsageOut(BaseModel):
    model: Optional[str] = None
    purpose: Optional[str] = None
    input_tokens: int = 0
    output_tokens: int = 0
    cost_rub: float = 0.0
    attempt: int = 1


class TraceStepOut(BaseModel):
    index: int
    state: str
    label_ru: str
    icon: str
    started_at: datetime
    duration_ms: int
    summary: str
    result_status: str = "ok"
    tools_called: list[str] = Field(default_factory=list)
    llm_usage: LLMUsageOut = Field(default_factory=LLMUsageOut)


class TraceOut(BaseModel):
    schema_version: str = "1.0.0"
    total_duration_ms: int = 0
    total_cost_rub: float = 0.0
    steps: list[TraceStepOut] = Field(default_factory=list)