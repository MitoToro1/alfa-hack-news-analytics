from ingest.rss_parser import classify, collect, dedup, news_id, parse_rss, strip_html

SAMPLE = """<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>ЦБ сохранил ключевую ставку</title>
      <link>https://example.test/rate</link>
      <description>&lt;p&gt;Ключевая &lt;b&gt;ставка&lt;/b&gt; без изменения.&lt;/p&gt;</description>
      <pubDate>Mon, 26 Oct 2026 08:00:00 +0300</pubDate>
    </item>
    <item>
      <title>Повтор той же новости</title>
      <link>https://example.test/rate</link>
      <description>дубль</description>
      <pubDate>Mon, 26 Oct 2026 09:00:00 +0300</pubDate>
    </item>
    <item>
      <title>Матч завершился вничью</title>
      <link>https://example.test/sport</link>
      <description>Счёт 1:1, без экономических последствий.</description>
      <pubDate>Mon, 26 Oct 2026 07:00:00 +0300</pubDate>
    </item>
  </channel>
</rss>
""".encode("utf-8")


def test_parse_strips_html_and_hashes_url():
    items = parse_rss(SAMPLE, "Тест")
    rate = items[0]
    assert rate["url"] == "https://example.test/rate"
    assert rate["id"] == news_id(rate["url"])
    assert "<" not in rate["body"]
    assert "ставка" in rate["body"]
    assert rate["source"] == "Тест"
    assert rate["published_at"]
    assert "ставка" in rate["topics"]
    assert rate["relevant"] is True


def test_dedup_keeps_first_url():
    items = parse_rss(SAMPLE, "Тест")
    unique = dedup(items)
    urls = [item["url"] for item in unique]
    assert urls == ["https://example.test/rate", "https://example.test/sport"]
    assert unique[0]["title"] == "ЦБ сохранил ключевую ставку"


def test_one_feed_failure_does_not_stop_collection():
    feeds = (
        {"source": "Живая", "url": "https://example.test/ok"},
        {"source": "Падает", "url": "https://example.test/down"},
    )

    def fetch(url, timeout):
        if url.endswith("/down"):
            raise TimeoutError("лента недоступна")
        return SAMPLE

    items, report = collect(feeds, limit=10, fetch=fetch, timeout=10)
    assert [row["source"] for row in report] == ["Живая", "Падает"]
    assert report[0]["ok"] is True
    assert report[1]["ok"] is False
    assert len(items) == 2


def test_topic_classification():
    cases = {
        "ставка": ("Банк сохранил ключевую ставку", True),
        "курс": ("Рубль укрепился к юаню", True),
        "нефть": ("Цены на нефть Brent выросли", True),
        "золото": ("Спрос на золото остаётся высоким", True),
        "санкции": ("ЕС расширил санкционный список", True),
        "налоги": ("Минфин уточнил налог на прибыль", True),
        "инфляция": ("Инфляция замедлилась в сентябре", True),
        "прочее": ("В городе открыли новый парк", False),
    }
    for expected, (text, relevant) in cases.items():
        topics, is_relevant = classify(text, "")
        assert topics[0] == expected
        assert is_relevant is relevant


def test_topic_no_substring_false_positives():
    for text in (
        "Поставки мебели из КНР ограничат",
        "В Курской области приняли закон",
        "Город выделит 782 млрд рублей на парки",
        "Конкурс ресурсов для школ",
    ):
        topics, is_relevant = classify(text, "")
        assert topics == ["прочее"] and is_relevant is False, text


def test_strip_html_unescapes_entities():
    assert strip_html("<p>ставка &amp; курс</p>") == "ставка & курс"
