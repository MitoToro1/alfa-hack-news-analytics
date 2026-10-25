from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class CompanyProfile(BaseModel):
    client_id: str
    company_name: str
    industry: str
    okved_code: str
    revenue_rub: float = Field(ge=0)
    products: list[str] = Field(default_factory=list)
    region: str
    city: str
    employees_gradation: str
    age_gradation: str
    eco_stage: str
    client_type: str
    fts_flag: bool
    fts_country: Optional[str] = None
    factoring_mark: bool
    group_id: Optional[str] = None
    negative_mark: bool
    # финансовые поля (для расчёта impact в рублях)
    loan_portfolio_rub: float = 0.0
    loan_floating_rate_share: float = 0.0
    deposit_balance_rub: float = 0.0
    lease_portfolio_rub: float = 0.0


class Counterparty(BaseModel):
    counterparty_id: str
    direction: Literal["outgoing", "incoming"]
    total_amount_rub: float = Field(ge=0)
    payments_count: int = Field(ge=0)


class NewsItem(BaseModel):
    news_id: str
    title: str
    source: str
    url: Optional[str] = None
    published_at: datetime
    summary: str
    body: str
    keywords: list[str] = Field(default_factory=list)


class AnalyticsChunk(BaseModel):
    chunk_id: str
    doc_id: str
    title: str
    published_at: datetime
    snippet: str
    text: str
    score: float = 0.0