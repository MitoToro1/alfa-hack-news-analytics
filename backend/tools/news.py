from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Optional

from schemas.tools import NewsItem


_INJECTED_NEWS: dict[str, dict] = {}


def inject_news(item: "NewsItem") -> None:
    """Добавляет произвольную новость в in-memory store (для эндпоинта жюри)."""
    _INJECTED_NEWS[item.news_id] = item.model_dump(mode="json")


def _load_news() -> list[dict]:
    here = Path(__file__).resolve()
    base: list[dict] = []
    for candidate in [
        here.parents[1] / "mock_data" / "news.json",
        here.parents[2] / "news.json",
        Path.cwd() / "news.json",
    ]:
        if candidate.exists():
            with open(candidate, "r", encoding="utf-8") as f:
                base = json.load(f)
            break
    return base + list(_INJECTED_NEWS.values())


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.lower(), flags=re.UNICODE))


def _score(query: str, item: dict) -> float:
    q = _tokens(query)
    if not q:
        return 0.0
    text = f"{item.get('title', '')} {item.get('summary', '')} {item.get('body', '')} {' '.join(item.get('keywords', []))}"
    return len(q & _tokens(text)) / len(q)


async def search_news(query: str, limit: int = 10) -> list[NewsItem]:
    raw = _load_news()
    scored = [(item, _score(query, item)) for item in raw]
    scored = [(i, s) for i, s in scored if s > 0]
    scored.sort(key=lambda x: x[1], reverse=True)
    return [NewsItem.model_validate(item) for item, _ in scored[:limit]]


async def get_news_by_id(news_id: str) -> Optional[NewsItem]:
    for item in _load_news():
        if item.get("news_id") == news_id:
            return NewsItem.model_validate(item)
    return None