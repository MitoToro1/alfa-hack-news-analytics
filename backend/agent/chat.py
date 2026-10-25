"""ChatAgent — Q&A over InsightDetail.

POST /api/chat: принимает готовый InsightDetail + вопрос,
возвращает короткий ответ (2-4 предложения) plain text.
"""
from __future__ import annotations

import json
import os
import re
from typing import TYPE_CHECKING

from agent.llm import LLMClient

if TYPE_CHECKING:
    from schemas.insight import InsightDetail


CHAT_SYSTEM_PROMPT = """Ты — AI-ассистент Альфа-Банка. Отвечай на вопросы пользователя по конкретному новостному инсайту.

Правила:
1. Опирайся ТОЛЬКО на предоставленный JSON инсайта. Не выдумывай факты, цифры и источники.
2. Если в инсайте нет информации по вопросу — честно скажи: "В предоставленном анализе этой информации нет".
3. Будь кратким и по делу: 2-4 предложения.
4. Можешь ссылаться на разделы: "Как указано в разделе Риски...", "Согласно позиции банка...".
5. Если спрашивают про сценарий ("что если ставка 16%") — объясни логику из impact.formula, не выдумывай новых цифр.
6. Не давай индивидуальных инвестиционных рекомендаций.
7. Пиши простым бизнес-языком. НЕ используй слова impact, formula, needs_data, ai_inference, JSON.
7. Отвечай ПРОСТЫМ ТЕКСТОМ, без JSON и без markdown-обёрток.
"""


def _extract_text(raw: str) -> str:
    """Убирает возможную JSON-обёртку {"answer": "..."} и markdown."""
    text = raw.strip()
    # markdown fence
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*\n?", "", text)
        text = re.sub(r"\n?```\s*$", "", text).strip()
    # JSON с ключом answer/text/reply
    if text.startswith("{") and text.endswith("}"):
        try:
            obj = json.loads(text)
            for key in ("answer", "text", "reply", "response"):
                if isinstance(obj.get(key), str):
                    return obj[key].strip()
        except json.JSONDecodeError:
            pass
    return text


class ChatAgent:
    def __init__(self, llm: LLMClient, model: str | None = None):
        self.llm = llm
        self.model = model or os.getenv("LLM_MODEL_CHAT", "google/gemma-4-26b-a4b-it")

    async def answer(self, insight: "InsightDetail", question: str) -> str:
        insight_json = insight.model_dump_json(indent=2)
        user_prompt = (
            f"<insight_context>\n{insight_json}\n</insight_context>\n\n"
            f"<user_question>\n{question}\n</user_question>\n\n"
            f"Ответь простым текстом (2-4 предложения), без JSON. "
            f"Опирайся строго на контекст инсайта."
        )
        raw, _ = await self.llm.complete(
            system=CHAT_SYSTEM_PROMPT,
            user=user_prompt,
            model=self.model,
            purpose="chat",
            ctx=None,  # type: ignore[arg-type]
        )
        return _extract_text(raw)