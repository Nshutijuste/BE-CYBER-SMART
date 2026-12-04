"""Pure-Python Isolation Forest (trained on benign traffic) + rules-only baseline."""

from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
import random

from app.services.scam_analyzer import analyze_scam_text
from app.services.synthetic_dataset import (
    SyntheticSample,
    extract_sample_features,
    generate_synthetic_dataset,
)

DEFAULT_MODEL_PATH = Path(__file__).resolve().parents[2] / "data" / "isolation_forest_model.json"

FEATURE_NAMES: tuple[str, ...] = (
    "length",
    "digit_count",
    "has_url",
    "has_pin_otp",
    "has_urgency",
    "has_money_lure",
    "has_zero_width",
    "has_punycode",
    "has_suspicious_tld",
    "has_http_plain",
)


def _c_factor(n: int) -> float:
    """Average path length of unsuccessful search in a BST (Liu et al., 2008)."""
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    harmonic = math.log(n - 1) + 0.5772156649
    return 2.0 * harmonic - (2.0 * (n - 1) / n)


def _to_vector(features: dict[str, float | int]) -> list[float]:
    return [
        float(features.get("length", 0.0)) / 200.0 if name == "length"
        else float(features.get("digit_count", 0.0)) / 20.0 if name == "digit_count"
        else float(features.get(name, 0.0))
        for name in FEATURE_NAMES
    ]


def _build_itree(
    rows: list[list[float]],
    height: int,
    max_height: int,
    rng: random.Random,
) -> dict:
    if height >= max_height or len(rows) <= 1:
        return {"leaf": True, "size": len(rows)}

    dim = len(rows[0])
    candidates = [
        d for d in range(dim) if min(r[d] for r in rows) < max(r[d] for r in rows)
    ]
    if not candidates:
        return {"leaf": True, "size": len(rows)}

    feat = rng.choice(candidates)
    lo = min(r[feat] for r in rows)
    hi = max(r[feat] for r in rows)
    split = rng.uniform(lo, hi)

    left = [r for r in rows if r[feat] < split]
    right = [r for r in rows if r[feat] >= split]
    if not left or not right:
        return {"leaf": True, "size": len(rows)}

    return {
        "leaf": False,
        "feat": feat,
        "split": split,
        "left": _build_itree(left, height + 1, max_height, rng),
        "right": _build_itree(right, height + 1, max_height, rng),
    }


def _path_length(node: dict, vec: list[float], current_height: int = 0) -> float:
    if node.get("leaf"):
        return current_height + _c_factor(int(node.get("size", 1)))
    if vec[int(node["feat"])] < float(node["split"]):
        return _path_length(node["left"], vec, current_height + 1)
    return _path_length(node["right"], vec, current_height + 1)


@dataclass(frozen=True)
class IsolationForestModel:
    n_trees: int
    sample_size: int
    threshold: float
    trees: list[dict]
    trained_benign_count: int

    def anomaly_score(self, vec: list[float]) -> float:
        avg_h = sum(_path_length(t, vec) for t in self.trees) / max(1, len(self.trees))
        denom = _c_factor(self.sample_size)
        if denom <= 0:
            return 0.5
        return 2.0 ** (-(avg_h / denom))

    def predict(self, features: dict[str, float | int]) -> tuple[int, float]:
        score = self.anomaly_score(_to_vector(features))
        return (1 if score >= self.threshold else 0), round(score, 4)

    def to_dict(self) -> dict:
        return {
            "model_type": "isolation_forest",
            "feature_names": list(FEATURE_NAMES),
            "n_trees": self.n_trees,
            "sample_size": self.sample_size,
            "threshold": self.threshold,
            "trained_benign_count": self.trained_benign_count,
            "trees": self.trees,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "IsolationForestModel":
        return cls(
            n_trees=int(data["n_trees"]),
            sample_size=int(data["sample_size"]),
            threshold=float(data["threshold"]),
            trees=list(data["trees"]),
            trained_benign_count=int(data["trained_benign_count"]),
        )


def train_isolation_forest(
    records: list[SyntheticSample],
    *,
    n_trees: int = 80,
    sample_size: int = 48,
    seed: int = 42,
) -> IsolationForestModel:
    """Train Isolation Forest on benign-majority traffic (90% benign + 10% scam) and calibrate threshold."""
    rng = random.Random(seed)
    benign_train = [_to_vector(r.features) for r in records if r.split == "train" and r.label == 0]
    scam_train = [_to_vector(r.features) for r in records if r.split == "train" and r.label == 1]
    if not benign_train:
        raise ValueError("No benign training samples available.")

    # Standard 10% contamination so anomaly-only indicators are split candidates and isolated near root.
    contam_count = min(len(scam_train), max(2, len(benign_train) // 9))
    train_pool = benign_train + rng.sample(scam_train, contam_count)

    effective_sub = min(sample_size, len(train_pool))
    max_height = max(1, math.ceil(math.log2(max(2, effective_sub))))
    trees: list[dict] = []
    for _ in range(n_trees):
        sub = rng.sample(train_pool, effective_sub)
        trees.append(_build_itree(sub, 0, max_height, rng))

    temp_model = IsolationForestModel(
        n_trees=n_trees,
        sample_size=effective_sub,
        threshold=0.5,
        trees=trees,
        trained_benign_count=len(benign_train),
    )
    benign_scores = sorted(temp_model.anomaly_score(v) for v in benign_train)
    p95_idx = min(len(benign_scores) - 1, int(0.95 * len(benign_scores)))
    calibrated = round(benign_scores[p95_idx] + 0.01, 4)

    return IsolationForestModel(
        n_trees=n_trees,
        sample_size=effective_sub,
        threshold=calibrated,
        trees=trees,
        trained_benign_count=len(benign_train),
    )


def save_isolation_forest(model: IsolationForestModel, path: Path = DEFAULT_MODEL_PATH) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(model.to_dict()), encoding="utf-8")
    return path


def load_or_train_isolation_forest(path: Path = DEFAULT_MODEL_PATH) -> IsolationForestModel:
    if path.exists():
        return IsolationForestModel.from_dict(json.loads(path.read_text(encoding="utf-8")))
    records = generate_synthetic_dataset()
    model = train_isolation_forest(records)
    save_isolation_forest(model, path)
    return model


def predict_rules_baseline(text: str, url: str | None = None) -> tuple[int, int]:
    """Rules-only baseline using scam_analyzer risk_score >= 25 (or zero-width/punycode)."""
    res = analyze_scam_text(text)
    feats = extract_sample_features(text, url)
    score = res.risk_score
    if feats["has_zero_width"] or feats["has_punycode"] or feats["has_suspicious_tld"]:
        score = max(score, 30)
    return (1 if score >= 25 else 0), score
