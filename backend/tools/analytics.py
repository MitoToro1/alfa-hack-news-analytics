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


# Тема материала — по заголовку. Если в заголовке темы нет, смотрим текст.
_TOPIC_STEMS = (
    ("rate", ("ставк", "дкп", "ключев", "цб", "фондирован")),
    ("oil", ("нефт", "brent")),
    ("gold", ("золот",)),
    ("fx", ("рубл", "валют", "курс")),
    ("sanctions", ("санкц",)),
    ("tax", ("налог", "минфин")),
)


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.lower(), flags=re.UNICODE))


def _topics(text: str) -> set[str]:
    folded = text.lower().replace("ё", "е")
    return {name for name, stems in _TOPIC_STEMS if any(stem in folded for stem in stems)}


def _chunk_topics(item: dict) -> set[str]:
    titled = _topics(str(item.get("title") or ""))
    if titled:
        return titled
    return _topics(f"{item.get('snippet', '')} {item.get('text', '')}")


def _score(query: str, item: dict) -> float:
    q = _tokens(query)
    if not q:
        return 0.0
    text = f"{item.get('title', '')} {item.get('snippet', '')} {item.get('text', '')}"
    return len(q & _tokens(text)) / len(q)


async def search_alfa_analytics(query: str, limit: int = 3) -> list[AnalyticsChunk]:
    """Материалы ЦМИ только по теме запроса. Если темы нет в корпусе — пустой список."""
    raw = _load_analytics()
    if not raw:
        return []
    query_topics = _topics(query)
    chosen: list[AnalyticsChunk] = []
    for item in raw:
        if query_topics and not (query_topics & _chunk_topics(item)):
            continue
        score = _score(query, item)
        if not query_topics and score <= 0:
            continue
        if score <= 0:
            score = 0.01
        chosen.append(AnalyticsChunk.model_validate({**item, "score": score}))
    chosen.sort(key=lambda chunk: chunk.score, reverse=True)
    return chosen[:limit]