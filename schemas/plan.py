from enum import Enum

from pydantic import BaseModel, Field


class ToolName(str, Enum):
    get_company_profile = "get_company_profile"
    get_company_products = "get_company_products"
    get_counterparties = "get_counterparties"
    search_news = "search_news"
    search_alfa_analytics = "search_alfa_analytics"


class PlanStep(BaseModel):
    step_id: int = Field(ge=1)
    tool: ToolName
    args: dict = Field(default_factory=dict)
    purpose: str


class AgentPlan(BaseModel):
    plan_id: str
    goal: str
    steps: list[PlanStep] = Field(default_factory=list)