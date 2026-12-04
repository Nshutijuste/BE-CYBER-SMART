"""Anonymised scam trends and synthetic incident timeline & correlation."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models.report import ScamReport

_BASELINE_BY_CATEGORY = {
    "mobile_money_scam": 42,
    "phishing_link": 31,
    "account_hijack": 18,
    "extortion_or_impersonation": 12,
    "other": 7,
}

_BASELINE_BY_CHANNEL = {
    "sms": 48,
    "whatsapp": 29,
    "call": 19,
    "website": 10,
    "app": 4,
}


def get_anonymised_trends(db: Session) -> dict:
    """Return aggregate non-PII scam trend counts (never exposes individual reports or PII)."""
    by_category: dict[str, int] = {}
    by_channel: dict[str, int] = {}
    total_reports = 0

    try:
        rows = db.scalars(select(ScamReport)).all()
        total_reports = len(rows)
        for r in rows:
            by_category[r.category] = by_category.get(r.category, 0) + 1
            by_channel[r.channel] = by_channel.get(r.channel, 0) + 1
    except SQLAlchemyError:
        total_reports = 0

    using_baseline = total_reports < 5
    return {
        "anonymised": True,
        "contains_pii": False,
        "data_source": "synthetic_baseline_plus_live" if using_baseline else "live_aggregated",
        "total_reports": total_reports if not using_baseline else sum(_BASELINE_BY_CATEGORY.values()),
        "by_category": _BASELINE_BY_CATEGORY if using_baseline else by_category,
        "by_channel": _BASELINE_BY_CHANNEL if using_baseline else by_channel,
        "privacy_note": "All counts are aggregated across categories and channels with zero personal identifiers.",
    }


def build_synthetic_incident_timeline() -> dict:
    """Generate a synthetic multi-channel incident timeline & correlation cluster for internal review."""
    return {
        "synthetic": True,
        "cluster_id": "SYN-CLUSTER-2026-01",
        "cluster_title": "Synthetic MoMo + Lookalike Domain Campaign",
        "correlation_summary": (
            "Synthetic correlation links 3 SMS phishing waves to 2 lookalike domains and 1 follow-up "
            "voice-reversal cluster within a 48-hour window."
        ),
        "events": [
            {
                "timestamp": "2026-12-01T08:15:00Z",
                "channel": "sms",
                "indicator": "mtn-momo-verify.xyz",
                "category": "phishing_link",
                "correlated_reports": 14,
                "note": "Initial bulk SMS lure claiming account suspension.",
            },
            {
                "timestamp": "2026-12-01T14:40:00Z",
                "channel": "web",
                "indicator": "rn0m0-mtn-support.top",
                "category": "phishing_link",
                "correlated_reports": 9,
                "note": "Secondary lookalike domain registered with matching login path.",
            },
            {
                "timestamp": "2026-12-02T10:05:00Z",
                "channel": "call",
                "indicator": "+234-SYNTHETIC-01",
                "category": "mobile_money_scam",
                "correlated_reports": 6,
                "note": "Follow-up social-engineering calls requesting OTP confirmation.",
            },
        ],
    }
