from __future__ import annotations

import json
import re
from pathlib import Path

from schemas.tools import AnalyticsChunk


def _load_analytics() -> list[dict]:
    here = Path(__file__).resolve()
    for candidate in [
        here.parents[1] / "mock_data" / "analytics.json",
        here.parents[2] / "analytics.json",
        Path.cwd() / "analytics.json",
    ]:
        if candidate.exists():
            with open(candidate, "r", encoding="utf-8") as f:
                return json.load(f)
    return []


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.lower(), flags=re.UNICODE))


def _score(query: str, item: dict) -> float:
    q = _tokens(query)
    if not q:
        return 0.0
    text = f"{item.get('title', '')} {item.get('snippet', '')} {item.get('text', '')}"
    return len(q & _tokens(text)) / len(q)


async def search_alfa_analytics(query: str, limit: int = 3) -> list[AnalyticsChunk]:
    """Keyword retrieval с fallback на полный корпус.

    Логика:
    1. Пытаемся найти чанки по keyword-match (токены запроса).
    2. Если нашли — возвращаем топ-N по score.
    3. Если НЕ нашли (новая/незнакомая новость от жюри) — отдаём все чанки
       с score=0. LLM-интерпретатор сам выберет релевантные или честно
       скажет "в корпусе нет подходящего материала".
    """
    raw = _load_analytics()
    if not raw:
        return []
    scored = []
    for item in raw:
        score = _score(query, item)
        scored.append(AnalyticsChunk.model_validate({**item, "score": score}))
    matched = [c for c in scored if c.score > 0]
    if matched:
        matched.sort(key=lambda c: c.score, reverse=True)
        return matched[:limit]
    # Fallback: возвращаем все чанки (корпус маленький, LLM разберётся)
    return scored[:limit]