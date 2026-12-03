from scripts.benchmark_ollama import (
    CATEGORIES,
    DEFAULT_DATASET,
    evaluate_model,
    extract_category,
    load_dataset,
)


def test_eval_dataset_has_20_en_and_20_rw():
    cases = load_dataset(DEFAULT_DATASET)
    assert len(cases) == 40
    assert sum(1 for c in cases if c.language == "en") == 20
    assert sum(1 for c in cases if c.language == "rw") == 20
    assert all(c.expected_category in CATEGORIES for c in cases)
    assert all(len(c.message.strip()) > 10 for c in cases)


def test_extract_category_handles_json_and_fenced_blocks():
    assert extract_category('{"category": "mobile_money_scam", "confidence": 0.92}') == "mobile_money_scam"
    assert extract_category('```json\n{"category": "phishing_link"}\n```') == "phishing_link"
    assert extract_category("This looks like account_hijack to me.") == "account_hijack"
    assert extract_category("unrelated text") is None


def test_evaluate_model_scores_mocked_responses(monkeypatch):
    cases = load_dataset(DEFAULT_DATASET)[:4]

    def fake_query(base_url, model, message, timeout=60.0):
        return '{"category": "mobile_money_scam", "confidence": 0.9}', 42.0

    monkeypatch.setattr("scripts.benchmark_ollama.query_ollama", fake_query)
    report = evaluate_model("http://127.0.0.1:11434", "mock-model", cases)
    assert report["total"] == 4
    assert report["accuracy"] == 1.0
    assert report["json_rate"] == 1.0
    assert report["avg_ms"] == 42.0
