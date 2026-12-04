from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.scam_eval import DEFAULT_EVAL_PATH, evaluate_detection_models
from app.services.scam_model import (
    IsolationForestModel,
    load_or_train_isolation_forest,
    predict_rules_baseline,
    train_isolation_forest,
)
from app.services.synthetic_dataset import (
    extract_sample_features,
    generate_synthetic_dataset,
)

client = TestClient(app)


def test_isolation_forest_trains_and_flags_scam_lookalike() -> None:
    records = generate_synthetic_dataset(seed=42, samples_per_class=80)
    model = train_isolation_forest(records, n_trees=60, sample_size=40, seed=42)
    assert model.n_trees == 60
    assert model.trained_benign_count == 60

    scam_feats = extract_sample_features(
        "URGENT MTN notice: confirm your account at http://mtn-momo-verify.xyz/login and enter PIN.",
        "http://mtn-momo-verify.xyz/login",
    )
    benign_feats = extract_sample_features(
        "Good morning, remember to bring your notebook to the digital safety workshop at 2pm.",
        None,
    )

    scam_pred, scam_score = model.predict(scam_feats)
    benign_pred, benign_score = model.predict(benign_feats)
    assert scam_score > benign_score
    assert scam_pred == 1
    assert benign_pred == 0


def test_model_serialization_and_rules_baseline() -> None:
    model = load_or_train_isolation_forest()
    roundtrip = IsolationForestModel.from_dict(model.to_dict())
    assert roundtrip.threshold == model.threshold
    assert roundtrip.n_trees == model.n_trees

    pred_scam, score_scam = predict_rules_baseline(
        "Alerte MOMO: vérifiez votre compte sur https://xn--m0m0-pay-rw.buzz/prize",
        "https://xn--m0m0-pay-rw.buzz/prize",
    )
    pred_benign, score_benign = predict_rules_baseline(
        "Bonjour, la réunion communautaire sur la cybersécurité commence à 14h.",
        None,
    )
    assert pred_scam == 1 and score_scam >= 30
    assert pred_benign == 0 and score_benign < 25


def test_evaluation_records_precision_recall_and_false_positives() -> None:
    report = evaluate_detection_models()
    assert report["test_split_size"] == 60
    assert DEFAULT_EVAL_PATH.exists()
    names = {m["model_name"] for m in report["models"]}
    assert names == {"isolation_forest", "rules_only_baseline", "hybrid_if_plus_rules"}
    for m in report["models"]:
        assert m["precision"] >= 0.90
        assert m["recall"] >= 0.90
        assert m["false_positive_rate"] <= 0.10
        assert m["lookalike_recall"] >= 0.90

    resp = client.get("/api/v1/detect/models/eval")
    assert resp.status_code == 200
    assert resp.json()["test_split_size"] == 60
