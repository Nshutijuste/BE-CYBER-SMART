"""Explainable multilingual (EN/RW/FR) scam text analyzer."""

import re
from dataclasses import dataclass

from app.services.triage_classifier import detect_language


@dataclass(frozen=True)
class DetectedSignal:
    id: str
    label: str
    weight: int
    matched_excerpt: str
    explanation: str


@dataclass(frozen=True)
class TextAnalysisResult:
    risk_score: int
    risk_level: str
    language: str
    signals: tuple[DetectedSignal, ...]
    summary: str


_RULES: tuple[tuple[str, str, int, re.Pattern[str], str], ...] = (
    (
        "secret_or_pin_request",
        "Asks for PIN, OTP, or password",
        32,
        re.compile(
            r"\b(pin|otp|one[-\s]?time\s*code|6[-\s]?digit|imibare\s*6|verification\s*code|password|ijambobanga|mot\s*de\s*passe|\*182\*)\b",
            re.IGNORECASE,
        ),
        "Legitimate banks, telcos, and friends never ask for your PIN, OTP, or password.",
    ),
    (
        "money_or_fee_lure",
        "Money, prize, or refund lure",
        26,
        re.compile(
            r"\b(won|prize|lottery|natsindiye|poromosiyo|gagné|prix|by\s*mistake|yibeshye|par\s*erreur|refund|kuyasubiza|rembourser|delivery\s*fee|yo\s*kuyizana|double\s*(your\s*)?(money|crypto)|ayankubira\s*kabiri)\b",
            re.IGNORECASE,
        ),
        "Unexpected prizes, wrong-transfer refund requests, and advance fees are classic scam hooks.",
    ),
    (
        "urgency_pressure",
        "Artificial urgency or account suspension",
        20,
        re.compile(
            r"\b(urgent|urgently|byihuse|immediately|ako\s*kanya|within\s*\d+\s*(hours?|minutes?)|suspended|yahagaritswe|suspendu|blocked|before\s*5pm|last\s*chance)\b",
            re.IGNORECASE,
        ),
        "Scammers create panic so you act before verifying.",
    ),
    (
        "suspicious_link_or_domain",
        "Suspicious link or shortened URL",
        24,
        re.compile(
            r"(https?://\S+|www\.\S+|\b(?:bit\.ly|tinyurl\.com|t\.co)/\S+|\b[a-z0-9-]+\.(?:xyz|top|tk|ml|ga|cf)\b)",
            re.IGNORECASE,
        ),
        "Links in unexpected SMS or WhatsApp messages often lead to fake login or card-harvesting pages.",
    ),
    (
        "impersonation_cue",
        "Authority or relative impersonation",
        20,
        re.compile(
            r"\b(mtn\s*support|airtel\s*money|bank\s*security|new\s*(whatsapp\s*)?number|nimero\s*nshya|nouveau\s*numéro|uncle|marume|police|customs|mupaka)\b",
            re.IGNORECASE,
        ),
        "Caller IDs, names, and profile photos can be faked easily.",
    ),
    (
        "threat_or_extortion",
        "Threat, blackmail, or extortion",
        30,
        re.compile(
            r"\b(threatening|kuntera\s*ubwoba|menace|edited\s*photos|amafoto\s*mabi|all\s*your\s*contacts|pay\s*double|nishyura\s*kabiri|leaked\s*video)\b",
            re.IGNORECASE,
        ),
        "Extortion threats demand payment under fear; paying leads to more demands.",
    ),
)

_SUMMARY_BY_LANG = {
    "high": {
        "en": "High scam risk detected. Do not click links, share codes, or send money.",
        "rw": "Hari ibimenyetso bikomeye by'ubutekamanyi. Ntukande ku mahuza, ntutange kode kandi ntutange amafaranga.",
        "fr": "Risque élevé d'arnaque détecté. Ne cliquez pas, ne partagez aucun code et n'envoyez pas d'argent.",
    },
    "medium": {
        "en": "Moderate risk signals found. Verify independently using an official number before acting.",
        "rw": "Hari ibimenyetso biteye inkeke. Banza ugenzure ukoresheje nimero yemewe mbere yo kugira icyo ukora.",
        "fr": "Signaux de risque modérés détectés. Vérifiez par un canal officiel avant d'agir.",
    },
    "low": {
        "en": "No strong scam patterns detected, but always stay cautious with unexpected requests.",
        "rw": "Nta bimenyetso bikomeye by'ubutekamanyi bigaragaye, ariko komeza ube maso.",
        "fr": "Aucun schéma d'arnaque fort détecté, mais restez vigilant face aux demandes inattendues.",
    },
}


def analyze_scam_text(text: str, *, language: str | None = None) -> TextAnalysisResult:
    cleaned = text.strip()
    lang = detect_language(cleaned, language)
    signals: list[DetectedSignal] = []
    score = 0

    for sig_id, label, weight, pattern, explanation in _RULES:
        match = pattern.search(cleaned)
        if match:
            score += weight
            signals.append(
                DetectedSignal(
                    id=sig_id,
                    label=label,
                    weight=weight,
                    matched_excerpt=match.group(0),
                    explanation=explanation,
                )
            )

    capped_score = min(100, score)
    if capped_score >= 60:
        level = "high"
    elif capped_score >= 25:
        level = "medium"
    else:
        level = "low"

    return TextAnalysisResult(
        risk_score=capped_score,
        risk_level=level,
        language=lang,
        signals=tuple(signals),
        summary=_SUMMARY_BY_LANG[level][lang],
    )
