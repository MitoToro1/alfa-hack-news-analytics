from main import _safe_http_url


def test_safe_http_url():
    assert _safe_http_url("https://interfax.ru/x") == "https://interfax.ru/x"
    assert _safe_http_url(" http://a.b ") == "http://a.b"
    assert _safe_http_url("javascript:alert(1)") is None
    assert _safe_http_url("JAVASCRIPT:alert(1)") is None
    assert _safe_http_url("data:text/html,<b>") is None
    assert _safe_http_url("") is None and _safe_http_url(None) is None
    assert _safe_http_url("https://" + "a" * 3000) is None
