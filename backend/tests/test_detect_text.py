from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_detect_text_flags_high_risk_scam_and_returns_evidence():
    res = client.post(
        "/api/v1/detect/text",
        json={
            "text": "URGENT from MTN support: your account is suspended. Click http://mtn-verify.xyz and enter your PIN immediately."
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["risk_level"] == "high"
    assert body["risk_score"] >= 60
    ids = {s["id"] for s in body["signals"]}
    assert "secret_or_pin_request" in ids
    assert "urgency_pressure" in ids
    assert "suspicious_link_or_domain" in ids


def test_detect_text_supports_kinyarwanda_and_low_risk():
    rw = client.post(
        "/api/v1/detect/text",
        json={"text": "Umuntu yanyoherereje SMS avuga ko yibeshye kuri MoMo none ari kunsaba kuyasubiza byihuse."},
    )
    assert rw.status_code == 200
    assert rw.json()["language"] == "rw"
    assert rw.json()["risk_level"] in ("medium", "high")

    benign = client.post(
        "/api/v1/detect/text",
        json={"text": "Good morning, remember to bring your notebook to the community workshop tomorrow."},
    )
    assert benign.status_code == 200
    assert benign.json()["risk_level"] == "low"
    assert benign.json()["risk_score"] < 25


def test_detect_text_rejects_short_input_and_redacts_secrets():
    assert client.post("/api/v1/detect/text", json={"text": "hi"}).status_code == 422

    res = client.post(
        "/api/v1/detect/text",
        json={"text": "Someone asked for my MoMo PIN is 4829 to send my prize."},
    )
    assert res.status_code == 200
    assert "pin" in res.json()["redacted_secrets"]


def test_detect_text_returns_ai_scam_indicators_with_never_proof_disclaimer():
    res = client.post(
        "/api/v1/detect/text",
        json={
            "text": (
                "Dear valued customer, I cannot talk right now so listen to this voice note. "
                "Account verification required by compliance department for [Customer_Name]."
            )
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ai_risk_score"] >= 55
    assert body["ai_risk_level"] == "high"
    ai_ids = {s["id"] for s in body["ai_indicators"]}
    assert "generic_template_salutation" in ai_ids
    assert "synthetic_voice_or_video_lure" in ai_ids
    assert "template_placeholder_leak" in ai_ids
    assert "never proof" in body["ai_disclaimer"].lower()
