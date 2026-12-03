from fastapi.testclient import TestClient

from app.main import app
from app.services.input_guard import sanitize_user_input


def test_sanitize_redacts_card_pin_otp_and_password():
    # 4111111111111111 is Luhn-valid test card
    raw = (
        "Someone asked for my card 4111 1111 1111 1111, "
        "my PIN is 4829, my OTP: 918273, and my password is MySecret99!"
    )
    res = sanitize_user_input(raw, language="en")
    assert res.had_secrets is True
    assert set(res.detected_types) == {"card_number", "pin", "otp", "password"}
    assert "4111" not in res.sanitized_text
    assert "4829" not in res.sanitized_text
    assert "918273" not in res.sanitized_text
    assert "MySecret99!" not in res.sanitized_text
    assert "[REDACTED_CARD]" in res.sanitized_text
    assert "[REDACTED_PIN]" in res.sanitized_text
    assert "[REDACTED_OTP]" in res.sanitized_text
    assert "[REDACTED_PASSWORD]" in res.sanitized_text
    assert res.warning_message is not None


def test_sanitize_allows_normal_incident_text_without_false_positive():
    res = sanitize_user_input("Someone sent me 50,000 RWF by mistake on MoMo.", language="en")
    assert res.had_secrets is False
    assert res.detected_types == ()
    assert res.warning_message is None


def test_classify_endpoint_reports_redacted_secrets():
    client = TestClient(app)
    res = client.post(
        "/api/v1/triage/classify",
        json={"message": "A caller asked for my MoMo PIN is 1938 and OTP 448822."},
    )
    assert res.status_code == 200
    body = res.json()
    assert "pin" in body["redacted_secrets"]
    assert "otp" in body["redacted_secrets"]
    assert body["privacy_warning"] is not None
