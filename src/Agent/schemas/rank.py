from enum import Enum

from pydantic import BaseModel, Field


class RankVerdict(str, Enum):
    relevant = "relevant"
    borderline = "borderline"
    irrelevant = "irrelevant"


class RankResult(BaseModel):
    news_id: str
    score: float = Field(ge=0.0, le=1.0)
    verdict: RankVerdict
    reasoning: str
    matched_features: list[str] = Field(default_factory=list)