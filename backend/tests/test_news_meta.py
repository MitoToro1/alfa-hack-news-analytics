import json
import main


def test_attach_news_meta_fills_url_and_source_name():
    meta = {"news_001": {"news_id": "news_001", "url": "https://www.cbr.ru/x", "source": "Ведомости"}}
    data = {"insight": {"event": {"event_id": "news_001", "source_url": None},
                        "sources": [{"id": "news_001", "url": None}, {"id": "ana_001", "url": None}]}}
    out = main._attach_news_meta(data, meta)
    assert out["insight"]["event"]["source_url"] == "https://www.cbr.ru/x"
    assert out["insight"]["event"]["source_name"] == "Ведомости"
    assert out["insight"]["sources"][0]["url"] == "https://www.cbr.ru/x"
    assert out["insight"]["sources"][1]["url"] is None


def test_attach_news_meta_keeps_existing_and_unknown():
    meta = {"news_002": {"news_id": "news_002", "url": None, "source": "X"}}
    data = {"insight": {"event": {"event_id": "news_002", "source_url": "https://keep"}, "sources": []}}
    assert main._attach_news_meta(data, meta)["insight"]["event"]["source_url"] == "https://keep"
    other = {"insight": {"event": {"event_id": "user_1"}}}
    assert main._attach_news_meta(other, meta) == {"insight": {"event": {"event_id": "user_1"}}}


def test_demo_news_urls_are_https_or_null():
    items = json.loads(main.NEWS_PATH.read_text(encoding="utf-8"))
    for n in items:
        assert n["url"] is None or n["url"].startswith("https://")
