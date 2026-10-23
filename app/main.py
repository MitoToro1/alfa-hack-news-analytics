import os
import sys
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "src", "Agent"))

try:
    from agent.runner import AgentRunner
    from agent.chat import ChatAgent
    from agent.llm import RealLLMClient
except ImportError:
    AgentRunner = None
    ChatAgent = None
    RealLLMClient = None

app = FastAPI(title="Alpha Hackathon Backend API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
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

INSIGHTS_CACHE = {}

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/api/insights/{client_id}/{news_id}")
async def get_insight(client_id: str, news_id: str):
    if not AgentRunner:
        raise HTTPException(status_code=500, detail="Agent module not found")
    runner = AgentRunner(llm=RealLLMClient())
    detail = await runner.run(client_id, news_id)
    INSIGHTS_CACHE[detail.id] = detail
    return {"insight": detail.model_dump(), "trace": runner.get_trace()}

@app.post("/api/insights/arbitrary")
async def get_arbitrary_insight(payload: ArbitraryInsightRequest):
    if not AgentRunner:
        raise HTTPException(status_code=500, detail="Agent module not found")
    runner = AgentRunner(llm=RealLLMClient())
    detail = await runner.run_arbitrary(
        client_id=payload.client_id,
        title=payload.title,
        body=payload.body,
        url=payload.url
    )
    INSIGHTS_CACHE[detail.id] = detail
    return {"insight": detail.model_dump(), "trace": runner.get_trace()}

@app.post("/api/chat")
async def chat_with_insight(payload: ChatRequest):
    if not ChatAgent:
        raise HTTPException(status_code=500, detail="Chat module not found")
    insight = INSIGHTS_CACHE.get(payload.insight_id)
    if not insight:
        raise HTTPException(status_code=404, detail="Insight not found in cache")
    agent = ChatAgent(llm=RealLLMClient())
    answer = await agent.answer(insight, payload.question)
    return {"answer": answer}