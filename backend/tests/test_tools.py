import asyncio

from tools.analytics import search_alfa_analytics
from tools.company import get_company_products, get_company_profile, get_counterparties
from tools.news import get_news_by_id, search_news


def _run(coro):
    return asyncio.run(coro)


def test_company_profile_syn1():
    p = _run(get_company_profile("SYN_1"))
    assert p.client_id == "SYN_1"
    assert "Кредит" in p.products
    assert "РКО" in p.products
    assert "Лизинг" not in p.products
    assert p.fts_flag is True
    assert p.revenue_rub > 0


def test_products_derivation_syn3():
    products = _run(get_company_products("SYN_3"))
    assert "Кредит" in products
    assert "Лизинг" in products
    assert "Зарплатный проект" not in products


def test_counterparties_aggregation():
    cps = _run(get_counterparties("SYN_1"))
    assert len(cps) >= 2
    directions = {c.direction for c in cps}
    assert directions == {"outgoing", "incoming"}
    assert all(c.total_amount_rub > 0 for c in cps)


def test_search_news_rate():
    results = _run(search_news("ключевая ставка"))
    assert len(results) >= 1
    assert any("ставк" in r.title.lower() for r in results)


def test_search_news_sanctions():
    results = _run(search_news("санкции"))
    assert any("санкц" in r.title.lower() for r in results)


def test_get_news_by_id():
    item = _run(get_news_by_id("news_001"))
    assert item is not None
    assert item.news_id == "news_001"


def test_search_analytics_rate():
    chunks = _run(search_alfa_analytics("ставка"))
    assert len(chunks) >= 1
    assert any("ставк" in c.title.lower() for c in chunks)
    assert chunks[0].score > 0


def test_rate_news_does_not_attach_gold_review():
    chunks = _run(search_alfa_analytics("Банк России сохранил ключевую ставку"))
    titles = [c.title.lower() for c in chunks]
    assert titles
    assert all("золот" not in title for title in titles)
    assert any("ставк" in title for title in titles)


def test_bank_source_title_comes_from_cmi_material():
    from types import SimpleNamespace

    from agent.runner import _attach_bank_source

    chunk = SimpleNamespace(
        title="Ключевая ставка ЦБ РФ: ставка без изменения на 14,0%, риторика стала жестче",
        score=0.8,
    )
    insight = {"bank_perspective": {"analysis": "Ставка сохранится.", "source_url": None}}
    _attach_bank_source(insight, SimpleNamespace(analytics=[chunk]))
    assert insight["bank_perspective"]["source_url"] is None
    assert insight["bank_perspective"]["source_title"] == chunk.title


def test_oil_news_without_cmi_material_attaches_nothing():
    chunks = _run(search_alfa_analytics("Цены на нефть Brent выросли"))
    assert chunks == []