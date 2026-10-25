from __future__ import annotations

import json
import re
from typing import Any


_FENCE_RE = re.compile(r"^```(?:json|JSON)?\s*|\s*```$", re.MULTILINE)
_BRACKETS = (("{", "}"), ("[", "]"))


def _try_json(candidate: str) -> Any:
    try:
        return json.loads(candidate)
    except json.JSONDecodeError:
        return None


def extract_json(text: str) -> Any:
    """Достаёт JSON из ответа LLM, терпимо к markdown-фенсам и шуму.

    Ключевой момент: если в тексте есть и объект, и массив, выбираем ту
    конструкцию, чья открывающая скобка встречается РАНЬШЕ. Иначе для
    `[... {"x":1} ...]` мы случайно резали бы по внутреннему `{`.
    """
    if not text or not text.strip():
        raise ValueError("Пустой ответ модели")

    stripped = text.strip()

    parsed = _try_json(stripped)
    if parsed is not None:
        return parsed

    if stripped.startswith("```"):
        cleaned = _FENCE_RE.sub("", stripped).strip()
        parsed = _try_json(cleaned)
        if parsed is not None:
            return parsed

    # Ищем все открывающие скобки, сортируем по позиции в тексте,
    # и для каждой пробуем взять от неё до ПОСЛЕДНЕЙ парной закрывающей.
    candidates: list[tuple[int, str, str]] = []
    for open_ch, close_ch in _BRACKETS:
        start = stripped.find(open_ch)
        if start == -1:
            continue
        candidates.append((start, open_ch, close_ch))

    candidates.sort(key=lambda c: c[0])

    for _, open_ch, close_ch in candidates:
        start = stripped.find(open_ch)
        end = stripped.rfind(close_ch)
        if end <= start:
            continue
        parsed = _try_json(stripped[start : end + 1])
        if parsed is not None:
            return parsed

    preview = stripped[:200].replace("\n", " ")
    raise ValueError(f"Не удалось извлечь JSON из ответа модели. Начало: {preview!r}")