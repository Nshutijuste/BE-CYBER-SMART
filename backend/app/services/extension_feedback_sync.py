"""Zero-PII Self-Learning Feedback (Isolation Forest) & Encrypted Cross-Device Sync (w15-6).

Privacy & security guarantees:
- Feedback accepts ONLY SHA-256 domain hashes, enumerated signal kinds, and numeric feature vectors.
- Any accidental PII (email, phone, query params) is rejected before storage.
- Cross-device sync profiles are encrypted at rest with AES-256-GCM (FieldCipher) and
  cryptographically bound to the owning user ID via AAD.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.core.config import Settings, get_settings
from app.core.crypto import FieldCipher

logger = logging.getLogger(__name__)
_HEX64_RE = re.compile(r"^[0-9a-f]{64}$")
_SAFE_SIGNAL_RE = re.compile(r"^[a-z0-9_:-]{2,64}$")
_PII_GUARD_RE = re.compile(
    r"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\+?2507[2389]\d{7}|\?.*=)"
)

_FEATURE_KEYS: tuple[str, ...] = (
    "risk_score",
    "has_punycode",
    "has_cross_origin_form",
    "missing_sri_count",
    "http_downgrade",
)

_ALLOWED_VERDICTS = frozenset({"false_positive", "confirmed_threat", "suspicious_script"})


@dataclass
class _FeedbackRecord:
    domain_hash: str
    verdict_feedback: str
    signal_kinds: list[str]
    vector: list[float]
    recorded_at: str


_FEEDBACK_BUFFER: list[_FeedbackRecord] = []
_DOMAIN_COUNTS: dict[str, dict[str, int]] = {}
_ENCRYPTED_SYNC_STORE: dict[str, dict[str, Any]] = {}
_MAX_BUFFER = 5000


def reset_extension_w15_state() -> None:
    """Clear in-memory feedback & sync state (for isolated tests)."""
    _FEEDBACK_BUFFER.clear()
    _DOMAIN_COUNTS.clear()
    _ENCRYPTED_SYNC_STORE.clear()


def _extract_vector(features: dict[str, float]) -> list[float]:
    return [float(features.get(k, 0.0)) for k in _FEATURE_KEYS]


def _score_anomaly(vector: list[float]) -> tuple[float, str]:
    """Run IsolationForest when enough samples exist; otherwise deterministic cold-start score."""
    if len(_FEEDBACK_BUFFER) >= 12:
        try:
            from sklearn.ensemble import IsolationForest

            matrix = [rec.vector for rec in _FEEDBACK_BUFFER[-500:]]
            clf = IsolationForest(n_estimators=50, contamination=0.1, random_state=42)
            clf.fit(matrix)
            # decision_function > 0 means inlier, < 0 means anomaly
            raw = float(clf.decision_function([vector])[0])
            anomaly_score = round(max(0.0, min(1.0, 0.5 - raw)), 4)
            return anomaly_score, "isolation_forest"
        except Exception as exc:  # noqa: BLE001
            logger.debug("IsolationForest fallback to cold-start heuristic: %s", exc)

    # Deterministic cold-start heuristic over normalized numeric features
    risk_norm = min(1.0, max(0.0, vector[0] / 100.0))
    flags = sum(1.0 for v in vector[1:] if v > 0) / max(1, len(vector) - 1)
    return round(min(1.0, 0.6 * risk_norm + 0.4 * flags), 4), "cold_start_heuristic"


def submit_zero_pii_feedback(
    *,
    domain_hash: str,
    verdict_feedback: str,
    signal_kinds: list[str],
    feature_vector: dict[str, float],
) -> dict[str, Any]:
    """Validate zero-PII constraints, record anonymized telemetry, and score anomaly."""
    clean_hash = domain_hash.strip().lower()
    if not _HEX64_RE.match(clean_hash):
        raise ValueError("domain_hash must be a 64-char lowercase SHA-256 hex digest (zero PII).")

    if verdict_feedback not in _ALLOWED_VERDICTS:
        raise ValueError(f"verdict_feedback must be one of {sorted(_ALLOWED_VERDICTS)}.")

    cleaned_signals: list[str] = []
    for sig in signal_kinds[:20]:
        s = sig.strip().lower()
        if _PII_GUARD_RE.search(s) or not _SAFE_SIGNAL_RE.match(s):
            raise ValueError("signal_kinds must contain only safe enum tokens with zero PII.")
        cleaned_signals.append(s)

    vector = _extract_vector(feature_vector)
    anomaly_score, model_mode = _score_anomaly(vector)

    rec = _FeedbackRecord(
        domain_hash=clean_hash,
        verdict_feedback=verdict_feedback,
        signal_kinds=cleaned_signals,
        vector=vector,
        recorded_at=datetime.now(UTC).isoformat(),
    )
    if len(_FEEDBACK_BUFFER) >= _MAX_BUFFER:
        _FEEDBACK_BUFFER.pop(0)
    _FEEDBACK_BUFFER.append(rec)

    counts = _DOMAIN_COUNTS.setdefault(
        clean_hash, {"false_positive": 0, "confirmed_threat": 0, "suspicious_script": 0}
    )
    counts[verdict_feedback] += 1

    return {
        "accepted": True,
        "zero_pii_verified": True,
        "domain_hash": clean_hash,
        "anomaly_score": anomaly_score,
        "model_mode": model_mode,
        "samples_buffered": len(_FEEDBACK_BUFFER),
        "domain_aggregate": dict(counts),
    }


def get_feedback_stats() -> dict[str, Any]:
    """Return aggregate non-PII calibration metrics."""
    totals = {"false_positive": 0, "confirmed_threat": 0, "suspicious_script": 0}
    for rec in _FEEDBACK_BUFFER:
        totals[rec.verdict_feedback] += 1
    return {
        "samples_buffered": len(_FEEDBACK_BUFFER),
        "unique_domain_hashes": len(_DOMAIN_COUNTS),
        "isolation_forest_ready": len(_FEEDBACK_BUFFER) >= 12,
        "totals": totals,
    }


def save_encrypted_sync_profile(
    *,
    user_id: str,
    profile: dict[str, Any],
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Encrypt and store cross-device extension preferences bound to user_id via AES-256-GCM AAD."""
    cfg = settings or get_settings()
    cipher = FieldCipher(cfg.field_encryption_key.get_secret_value())
    aad = f"ext-sync:{user_id}".encode()

    sanitized = {
        "language": str(profile.get("language", "en"))[:5],
        "protectionEnabled": bool(profile.get("protectionEnabled", True)),
        "strictHttpsWarn": bool(profile.get("strictHttpsWarn", True)),
        "trustedDomains": [
            str(d).strip().lower()[:160]
            for d in (profile.get("trustedDomains") or [])[:100]
            if isinstance(d, str) and "." in d
        ],
    }
    ciphertext = cipher.encrypt(json.dumps(sanitized, separators=(",", ":")), aad=aad)
    updated_at = datetime.now(UTC).isoformat()
    _ENCRYPTED_SYNC_STORE[user_id] = {
        "ciphertext": ciphertext,
        "updated_at": updated_at,
        "version": FieldCipher.VERSION,
    }
    return {
        "synced": True,
        "encrypted": True,
        "cipher": "AES-256-GCM",
        "updated_at": updated_at,
    }


def load_encrypted_sync_profile(
    *,
    user_id: str,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Decrypt and return the user's cross-device extension profile."""
    record = _ENCRYPTED_SYNC_STORE.get(user_id)
    if not record:
        return {
            "found": False,
            "profile": {
                "language": "en",
                "protectionEnabled": True,
                "strictHttpsWarn": True,
                "trustedDomains": [],
            },
            "updated_at": None,
        }

    cfg = settings or get_settings()
    cipher = FieldCipher(cfg.field_encryption_key.get_secret_value())
    aad = f"ext-sync:{user_id}".encode()
    plaintext = cipher.decrypt(record["ciphertext"], aad=aad)
    return {
        "found": True,
        "profile": json.loads(plaintext),
        "updated_at": record["updated_at"],
    }
