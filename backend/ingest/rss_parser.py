"""Отдельный сборщик RSS. Агента и API не импортирует, только читает ленты и пишет JSON."""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

# Банк России (https://www.cbr.ru/rss/eventrss) с этой машины не открывается:
# TLS-сертификат не проходит проверку. Вторая лента — публичный RSS ТАСС.
FEEDS = (
    {"source": "Интерфакс", "url": "https://www.interfax.ru/rss.asp"},
    {"source": "ТАСС", "url": "https://tass.ru/rss/v2.xml"},
)

# Шаблоны ищутся с начала слова, чтобы не ловить «поставки», «Курская», «млрд рублей».
TOPIC_RULES = (
    ("ставка", (r"\bставк", r"\bдкп\b", r"\bфондирован")),
    ("курс", (r"\bрубл(ь|я|ю|ем|е)\b", r"\bвалют", r"\bкурс(а|у|ом|е|ы|ов)?\b", r"\bюан")),
    ("нефть", (r"\bнефт", r"\bbrent\b", r"\bбаррел")),
    ("золото", (r"\bзолот",)),
    ("санкции", (r"\bсанкц",)),
    ("налоги", (r"\bналог", r"\bминфин")),
    ("инфляция", (r"\bинфляц",)),
)
TOPIC_PATTERNS = tuple((name, re.compile("|".join(stems))) for name, stems in TOPIC_RULES)

FEED_TIMEOUT_SEC = 10
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "data" / "rss" / "latest.json"
CHECK_PATH = "/api/insights/arbitrary"
USER_AGENT = "alfa-rss-parser/1.0"


def strip_html(value: str) -> str:
    text = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", value or "")
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def classify(title: str, body: str) -> tuple[list[str], bool]:
    folded = f"{title} {body}".lower().replace("ё", "е")
    topics = [name for name, pattern in TOPIC_PATTERNS if pattern.search(folded)]
    if not topics:
        return ["прочее"], False
    return topics, True


def news_id(url: str) -> str:
    return hashlib.sha256(url.encode("utf-8")).hexdigest()


def _text(node, name: str) -> str:
    child = node.find(name)
    if child is None or child.text is None:
        return ""
    return child.text.strip()


def _published(raw: str) -> str | None:
    if not raw:
        return None
    try:
        return parsedate_to_datetime(raw).isoformat()
    except (TypeError, ValueError, IndexError):
        return raw


def parse_rss(payload: bytes, source: str) -> list[dict]:
    root = ET.fromstring(payload)
    items = []
    for node in root.findall(".//item"):
        url = _text(node, "link") or _text(node, "guid")
        if not url:
            continue
        title = strip_html(_text(node, "title"))
        body = strip_html(_text(node, "description"))
        topics, relevant = classify(title, body)
        items.append(
            {
                "id": news_id(url),
                "title": title,
                "body": body,
                "url": url,
                "published_at": _published(_text(node, "pubDate")),
                "source": source,
                "topics": topics,
                "relevant": relevant,
            }
        )
    return items


def dedup(items: list[dict]) -> list[dict]:
    seen: set[str] = set()
    unique = []
    for item in items:
        url = item.get("url") or ""
        if not url or url in seen:
            continue
        seen.add(url)
        unique.append(item)
    return unique


def fetch_bytes(url: str, timeout: float = FEED_TIMEOUT_SEC) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def collect(feeds=FEEDS, *, limit: int = 10, fetch=fetch_bytes, timeout: float = FEED_TIMEOUT_SEC):
    gathered = []
    report = []
    for feed in feeds:
        try:
            parsed = parse_rss(fetch(feed["url"], timeout), feed["source"])
            gathered.extend(parsed)
            report.append(
                {"source": feed["source"], "url": feed["url"], "ok": True, "count": len(parsed), "error": None}
            )
        except Exception as exc:  # одна лента не должна останавливать сбор
            report.append(
                {
                    "source": feed["source"],
                    "url": feed["url"],
                    "ok": False,
                    "count": 0,
                    "error": f"{type(exc).__name__}: {exc}",
                }
            )
    items = dedup(gathered)
    items.sort(key=lambda item: item.get("published_at") or "", reverse=True)
    if limit is not None and limit >= 0:
        items = items[:limit]
    return items, report


def write_latest(items: list[dict], report: list[dict], path: Path = OUTPUT_PATH) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "feeds": report,
        "items": items,
    }
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def topic_counts(items: list[dict]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for item in items:
        topics = item.get("topics") or ["прочее"]
        # в сводке новость учитывается один раз — по первой теме
        name = topics[0]
        counts[name] = counts.get(name, 0) + 1
    return counts


def print_summary(items: list[dict], report: list[dict], path: Path) -> None:
    relevant = sum(1 for item in items if item.get("relevant"))
    print(f"Собрано: {len(items)}, релевантных: {relevant}")
    for row in report:
        state = "ok" if row["ok"] else f"ошибка ({row['error']})"
        print(f"  {row['source']}: {row['count']} ({state})")
    for name, count in topic_counts(items).items():
        print(f"  {name}: {count}")
    print(f"Файл: {path}")


def ui_link(ui: str, client_id: str, insight_id: str) -> str:
    query = urllib.parse.urlencode({"client": client_id, "news": insight_id})
    return f"{ui.rstrip('/')}/?{query}"


def analyze(items: list[dict], client_id: str, maximum: int, api: str, ui: str) -> int:
    chosen = [item for item in items if item.get("relevant")][:maximum]
    if not chosen:
        print("Релевантных новостей для разбора нет.")
        return 0
    sent = 0
    for item in chosen:
        body = item["body"] or item["title"]
        payload = json.dumps(
            {"client_id": client_id, "title": item["title"], "body": body, "url": item["url"]},
            ensure_ascii=False,
        ).encode("utf-8")
        request = urllib.request.Request(
            api.rstrip("/") + CHECK_PATH,
            data=payload,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        started = time.monotonic()
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:300]
            print(f"Разбор не создан ({exc.code}): {detail}")
            continue
        except Exception as exc:  # noqa: BLE001
            print(f"Разбор не создан: {type(exc).__name__}: {exc}")
            continue
        elapsed = time.monotonic() - started
        insight_id = (data.get("insight") or {}).get("insight_id") or ""
        print(f"Разбор {insight_id} за {elapsed:.0f} с")
        if insight_id:
            print(f"UI: {ui_link(ui, client_id, insight_id)}")
        sent += 1
    return sent


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Собрать экономические новости из RSS")
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--analyze", metavar="CLIENT_ID", default=None)
    parser.add_argument("--max", type=int, default=2)
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--ui", default="http://localhost:3000")
    args = parser.parse_args(argv)

    items, report = collect(limit=args.limit)
    path = write_latest(items, report)
    print_summary(items, report, path)
    if args.analyze:
        analyze(items, args.analyze, max(0, args.max), args.api, args.ui)
    return 0


if __name__ == "__main__":
    sys.exit(main())
