from studyflow.platforms.xuexitong import qr_login


def test_only_verified_scan_can_be_saved(monkeypatch):
    login = qr_login.QrLogin()
    assert login.accept(lambda: True)["stage"] == "idle"
    login._publish(login.generation, "approved", pending="_uid=fixture")
    saved = []
    monkeypatch.setattr(qr_login.credentials, "save", saved.append)
    assert login.status() == {"stage":"approved", "image":None}
    assert login.accept(lambda: False)["stage"] == "approved"
    assert not saved
    assert login.accept(lambda: True)["stage"] == "verified"
    assert saved == ["_uid=fixture"]
    assert login.accept(lambda: True)["stage"] == "verified"
    assert len(saved) == 1


def test_cancel_invalidates_late_scan_and_erases_secrets():
    login = qr_login.QrLogin()
    old = login.generation
    login._publish(old, "ready", image="data:image/png;base64,fixture")
    assert login.cancel()["stage"] == "cancelled"
    assert login.status() == {"stage":"cancelled", "image":None}
    assert not login._publish(old, "approved", pending="_uid=late")
    assert login.pending is None


def test_login_fields_and_image_are_strict():
    html = """
    <input id='uuid' value='0123456789abcdef0123456789abcdef'>
    <input id='enc' value='server-fixture'>
    <input id='doubleFactorLogin' value='true'>
    """
    assert qr_login._fields(html)["doubleFactorLogin"] == "true"
    assert qr_login._fields(html)["forbidotherlogin"] == ""
    import pytest
    with pytest.raises(ValueError):
        qr_login._fields(html.replace("0123456789abcdef0123456789abcdef", "../untrusted"))
    with pytest.raises(ValueError):
        qr_login._image_data(b"<html>not a QR image</html>")


def test_course_validation_precedes_local_storage(monkeypatch):
    from types import SimpleNamespace
    from requests.cookies import RequestsCookieJar

    class Session:
        def __init__(self):
            self.cookies = RequestsCookieJar()
            self.cookies.set("_uid", "fixture", domain=".chaoxing.com", path="/")
            self.cookies.set("foreign", "never-export", domain=".example.com", path="/")
            self.response = SimpleNamespace(status_code=302, is_redirect=True, text="")
        def post(self, url, **kwargs):
            assert url == qr_login.COURSES_URL
            assert kwargs["allow_redirects"] is False
            return self.response

    login = qr_login.QrLogin()
    session = Session()
    login._validate_login(login.generation, session)
    assert login.status()["stage"] == "unverified"
    assert login.pending is None
    session.response = SimpleNamespace(status_code=200, is_redirect=False, text="<div class='course-list'></div>")
    login._validate_login(login.generation, session)
    assert login.status() == {"stage":"approved", "image":None}
    assert login.pending == "_uid=fixture"
