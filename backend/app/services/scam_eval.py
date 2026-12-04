"""Evaluation metrics (precision, recall, false positives) for Isolation Forest vs rules-only baseline."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import json
from pathlib import Path

from app.services.scam_model import (
    load_or_train_isolation_forest,
    predict_rules_baseline,
)
from app.services.synthetic_dataset import SyntheticSample, generate_synthetic_dataset

DEFAULT_EVAL_PATH = Path(__file__).resolve().parents[2] / "data" / "detection_eval_metrics.json"


@dataclass(frozen=True)
class ModelMetrics:
    model_name: str
    total_test: int
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    lookalike_recall: float


def _compute_metrics(name: str, preds: list[tuple[SyntheticSample, int]]) -> ModelMetrics:
    tp = fp = tn = fn = 0
    lookalike_total = lookalike_tp = 0

    for sample, pred in preds:
        actual = sample.label
        if actual == 1 and pred == 1:
            tp += 1
        elif actual == 0 and pred == 1:
            fp += 1
        elif actual == 0 and pred == 0:
            tn += 1
        elif actual == 1 and pred == 0:
            fn += 1

        if sample.category == "lookalike_scam":
            lookalike_total += 1
            if pred == 1:
                lookalike_tp += 1

    precision = round(tp / (tp + fp), 4) if (tp + fp) else 0.0
    recall = round(tp / (tp + fn), 4) if (tp + fn) else 0.0
    f1 = round((2 * precision * recall) / (precision + recall), 4) if (precision + recall) else 0.0
    fpr = round(fp / (fp + tn), 4) if (fp + tn) else 0.0
    lookalike_recall = round(lookalike_tp / lookalike_total, 4) if lookalike_total else 0.0

    return ModelMetrics(
        model_name=name,
        total_test=len(preds),
        tp=tp,
        fp=fp,
        tn=tn,
        fn=fn,
        precision=precision,
        recall=recall,
        f1=f1,
        false_positive_rate=fpr,
        lookalike_recall=lookalike_recall,
    )


def evaluate_detection_models(
    *,
    save_path: Path | None = DEFAULT_EVAL_PATH,
) -> dict:
    """Evaluate Isolation Forest, Rules-only baseline, and Hybrid on the held-out test split."""
    records = generate_synthetic_dataset()
    test_records = [r for r in records if r.split == "test"]
    if_model = load_or_train_isolation_forest()

    if_preds: list[tuple[SyntheticSample, int]] = []
    rules_preds: list[tuple[SyntheticSample, int]] = []
    hybrid_preds: list[tuple[SyntheticSample, int]] = []

    for sample in test_records:
        if_pred, _ = if_model.predict(sample.features)
        rules_pred, _ = predict_rules_baseline(sample.text, sample.url)
        hybrid_pred = 1 if (if_pred == 1 or rules_pred == 1) else 0

        if_preds.append((sample, if_pred))
        rules_preds.append((sample, rules_pred))
        hybrid_preds.append((sample, hybrid_pred))

    report = {
        "recorded_at": datetime.now(timezone.utc).isoformat(),
        "test_split_size": len(test_records),
        "models": [
            asdict(_compute_metrics("isolation_forest", if_preds)),
            asdict(_compute_metrics("rules_only_baseline", rules_preds)),
            asdict(_compute_metrics("hybrid_if_plus_rules", hybrid_preds)),
        ],
    }
    if save_path is not None:
        save_path.parent.mkdir(parents=True, exist_ok=True)
        save_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report
