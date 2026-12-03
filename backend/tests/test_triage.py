from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.services.triage_classifier import KeywordTriageClassifier
from scripts.benchmark_ollama import load_dataset

client = TestClient(app)


def test_triage_classify_api_all_five_categories():
    samples = [
        ("Someone sent me 50,000 RWF by mistake on MoMo and asked me to refund it.", "mobile_money_scam"),
        ("My WhatsApp suddenly logged out after I shared a 6-digit code.", "account_hijack"),
        ("I got an SMS saying my bank account is suspended, click this link to verify my Visa card.", "phishing_link"),
        ("A loan app is threatening to message my contacts with edited photos unless I pay double.", "extortion_or_impersonation"),
        ("How do I turn on two-step verification on WhatsApp?", "safe_or_general"),
    ]
    for message, expected in samples:
        res = client.post("/api/v1/triage/classify", json={"message": message})
        assert res.status_code == 200
        body = res.json()
        assert body["category"] == expected
        assert 0.0 <= body["confidence"] <= 1.0


def test_triage_classify_rejects_blank_or_tiny_message():
    assert client.post("/api/v1/triage/classify", json={"message": "   "}).status_code == 422
    assert client.post("/api/v1/triage/classify", json={"message": "hi"}).status_code == 422


def test_triage_marks_unclear_message_for_clarification():
    res = client.post("/api/v1/triage/classify", json={"message": "hello something weird happened today"})
    assert res.status_code == 200
    body = res.json()
    assert body["category"] == "safe_or_general"
    assert body["needs_clarification"] is True
    assert body["threshold_used"] == 0.55
    assert "not sure" in (body["fallback_message"] or "").lower()
    assert len(body["clarifying_questions"]) == 4

    rw_res = client.post(
        "/api/v1/triage/classify",
        json={"message": "hari ikintu kidasanzwe cyabaye", "language": "rw"},
    )
    assert rw_res.status_code == 200
    rw_body = rw_res.json()
    assert rw_body["needs_clarification"] is True
    assert rw_body["language"] == "rw"
    assert rw_body["fallback_message"] is not None
    assert len(rw_body["clarifying_questions"]) == 4


def test_keyword_classifier_accuracy_on_20_plus_20_eval():
    dataset_path = Path(__file__).resolve().parents[1] / "data" / "eval_20_20.json"
    cases = load_dataset(dataset_path)
    clf = KeywordTriageClassifier()

    en_ok = sum(
        1 for c in cases if c.language == "en" and clf.classify(c.message, language="en").category == c.expected_category
    )
    rw_ok = sum(
        1 for c in cases if c.language == "rw" and clf.classify(c.message, language="rw").category == c.expected_category
    )
    assert en_ok >= 18, f"Expected >= 18/20 EN accuracy, got {en_ok}/20"
    assert rw_ok >= 18, f"Expected >= 18/20 RW accuracy, got {rw_ok}/20"
