from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.synthetic_dataset import (
    generate_synthetic_dataset,
    summarize_dataset,
)

client = TestClient(app)


def test_synthetic_dataset_is_deterministic_and_balanced() -> None:
    d1 = generate_synthetic_dataset(seed=42, samples_per_class=40)
    d2 = generate_synthetic_dataset(seed=42, samples_per_class=40)
    assert d1 == d2
    assert len(d1) == 120

    summary = summarize_dataset(d1)
    assert summary["by_category"] == {
        "benign": 40,
        "classic_scam": 40,
        "lookalike_scam": 40,
    }
    assert set(summary["by_language"].keys()) == {"en", "rw", "fr"}
    assert summary["by_split"]["train"] == 90
    assert summary["by_split"]["test"] == 30
    assert "brand_hyphen" in summary["by_lookalike_technique"]
    assert "punycode" in summary["by_lookalike_technique"]
    assert "zero_width" in summary["by_lookalike_technique"]
    assert "homoglyph_digit" in summary["by_lookalike_technique"]


def test_dataset_summary_endpoint_returns_lookalike_examples() -> None:
    resp = client.get("/api/v1/detect/dataset/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 240
    assert len(data["lookalike_examples"]) == 6
    assert all(ex["lookalike_technique"] for ex in data["lookalike_examples"])
