from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class ClaimType(str, Enum):
    fact = "fact"
    bank_analytics = "bank_analytics"
    ai_inference = "ai_inference"


class SourceType(str, Enum):
    news = "news"
    bank_analytics = "bank_analytics"
    client_data = "client_data"


class InsightStatus(str, Enum):
    ok = "ok"
    partial = "partial"
    error = "error"


class EventSourceType(str, Enum):
    external_news = "external_news"
    alfa_analytics = "alfa_analytics"


class Source(BaseModel):
    id: str
    type: SourceType
    title: str
    url: Optional[str] = None
    published_at: Optional[datetime] = None
    snippet: Optional[str] = None


class Section(BaseModel):
    text: str
    claim_type: ClaimType
    citations: list[str] = Field(default_factory=list)


class ClientContext(BaseModel):
    client_id: str
    company_name: str
    industry: str
    products: list[str] = Field(default_factory=list)


class Event(BaseModel):
    event_id: str
    title: str
    source_url: str
    source_type: EventSourceType
    published_at: datetime
    summary: str
    key_facts: list[str] = Field(default_factory=list)


class Relevance(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    reasoning: str


class Interpretation(BaseModel):
    why_it_matters: Section
    risks: list[Section] = Field(default_factory=list)
    opportunities: list[Section] = Field(default_factory=list)
    actions: list[Section] = Field(default_factory=list)


class BankPerspective(BaseModel):
    analysis: str
    source_url: Optional[str] = None


class AISummary(BaseModel):
    text: str
    model: str
    disclaimer: str


class InsightBody(BaseModel):
    insight_id: str
    client_context: ClientContext
    event: Event
    relevance: Relevance
    interpretation: Interpretation
    bank_perspective: Optional[BankPerspective] = None
    ai_summary: AISummary
    sources: list[Source] = Field(default_factory=list)


class InsightDetail(BaseModel):
    schema_version: str = "1.0.0"
    status: InsightStatus
    generated_at: datetime
    warnings: list[str] = Field(default_factory=list)
    insight: InsightBody


class InsightCard(BaseModel):
    insight_id: str
    title: str
    source_type: EventSourceType
    published_at: datetime
    relevance_score: float = Field(ge=0.0, le=1.0)
    has_bank_perspective: bool
    risks_count: int = Field(ge=0)
    opportunities_count: int = Field(ge=0)
    preview: str