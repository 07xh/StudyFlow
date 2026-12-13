from studyflow.services import update_manager, update_sources


def test_individual_proxy_selection_and_fallback_order():
    assert update_sources.source_order("gh-proxy.org", False) == ["gh-proxy.org"]
    assert update_sources.source_order("ghfast.top", False) == ["ghfast.top"]
    assert update_sources.source_order("gh-proxy.org", True) == ["gh-proxy.org", "ghfast.top", "github"]
    assert update_sources.source_order("ghfast.top", True) == ["ghfast.top", "gh-proxy.org", "github"]


def test_individual_proxy_settings_are_validated_and_persisted(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    for host in update_sources.PROXIES:
        saved = update_manager.save_preferences({
            "channel": "beta", "mode": "download", "source": host, "fallback": False
        })
        assert saved["source"] == host
        assert update_manager.preferences() == saved


def test_unapproved_proxy_settings_are_rejected():
    import pytest
    with pytest.raises(ValueError):
        update_manager.save_preferences({
            "channel": "beta", "mode": "download", "source": "evil.example", "fallback": True
        })
