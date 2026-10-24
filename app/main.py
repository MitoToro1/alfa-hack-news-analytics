import os
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Корень проекта — там, где лежат agent/, tools/, schemas/
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from agent.runner import AgentRunner  # noqa: E402
from agent.chat import ChatAgent      # noqa: E402
from agent.llm_real import RealLLMClient  # noqa: E402
from agent.budget import BudgetTracker    # noqa: E402

# Singleton-клиент: один LLMClient на процесс (свой бюджет-трекер, свой httpx-пул)
_llm_client = None
_insights_cache: dict[str, object] = {}
_CACHE_LIMIT = 50


def get_llm() -> RealLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = RealLLMClient(budget=BudgetTracker())
    return _llm_client


def _cache_put(insight_id: str, insight):
    _insights_cache[insight_id] = insight
    if len(_insights_cache) > _CACHE_LIMIT:
        # выкидываем самый старый (dict сохраняет порядок вставки)
        oldest = next(iter(_insights_cache))
        _insights_cache.pop(oldest, None)


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_llm()  # прогреваем клиента
    yield
    global _llm_client
    if _llm_client is not None:
        await _llm_client.aclose()
        _llm_client = None


app = FastAPI(title="Alpha Hackathon Backend API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # credential-режим с "*" запрещён
    allow_methods=["*"],
    allow_headers=["*"],
)


class ArbitraryInsightRequest(BaseModel):
    client_id: str
    title: str
    body: str
    url: str | None = None


class ChatRequest(BaseModel):
    insight_id: str
    question: str


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/insights/{client_id}/{news_id}")
async def get_insight(client_id: str, news_id: str):
    runner = AgentRunner(llm=get_llm())
    detail = await runner.run(client_id, news_id)
    _cache_put(detail.insight.insight_id, detail)  # правильное поле
    return {"insight": detail.model_dump(), "trace": runner.get_trace()}


@app.post("/api/insights/arbitrary")
async def get_arbitrary_insight(payload: ArbitraryInsightRequest):
    runner = AgentRunner(llm=get_llm())
    detail = await runner.run_arbitrary(
        client_id=payload.client_id,
        title=payload.title,
        body=payload.body,
        url=payload.url or "https://example.com/user-news",
    )
    _cache_put(detail.insight.insight_id, detail)
    return {"insight": detail.model_dump(), "trace": runner.get_trace()}


@app.post("/api/chat")
async def chat_with_insight(payload: ChatRequest):
    insight = _insights_cache.get(payload.insight_id)
    if not insight:
        raise HTTPException(status_code=404, detail="Insight not found in cache")
    agent = ChatAgent(llm=get_llm())
    answer = await agent.answer(insight, payload.question)
    return {"answer": answer}
