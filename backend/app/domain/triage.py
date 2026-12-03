"""Domain types and protocol for 5-category cybersecurity incident triage."""

from dataclasses import dataclass
from typing import Protocol

TRIAGE_CATEGORIES = (
    "mobile_money_scam",
    "account_hijack",
    "phishing_link",
    "extortion_or_impersonation",
    "safe_or_general",
)

DEFAULT_CONFIDENCE_THRESHOLD = 0.55
DEFAULT_RETRIEVAL_MIN_SCORE = 0.15


@dataclass(frozen=True)
class TriageResult:
    category: str
    confidence: float
    needs_clarification: bool
    threshold_used: float
    language: str
    matched_signals: tuple[str, ...]
    fallback_message: str | None = None
    clarifying_questions: tuple[str, ...] = ()


class TriageClassifier(Protocol):
    def classify(self, message: str, *, language: str | None = None) -> TriageResult: ...
