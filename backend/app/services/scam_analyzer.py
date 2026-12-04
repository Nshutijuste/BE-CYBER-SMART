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
    ai_risk_score: int = 0
    ai_risk_level: str = "low"
    ai_indicators: tuple[DetectedSignal, ...] = ()
    ai_disclaimer: str = ""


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

_AI_RULES: tuple[tuple[str, str, int, re.Pattern[str], str], ...] = (
    (
        "generic_template_salutation",
        "Generic mass-template phrasing",
        22,
        re.compile(
            r"\b(dear\s+(valued\s+)?(customer|user|client)|cher\s+client|mukiriya\s+mwiza|kindly\s+be\s+informed|please\s+be\s+advised|your\s+cooperation\s+is\s+highly\s+appreciated)\b",
            re.IGNORECASE,
        ),
        "Polished, generic salutations are common in AI-generated bulk phishing templates.",
    ),
    (
        "synthetic_voice_or_video_lure",
        "Voice-note or can't-talk impersonation excuse",
        28,
        re.compile(
            r"\b(can'?t\s+(talk|pick\s+up)\s+right\s+now|cannot\s+talk|listen\s+to\s+(this|my)\s+voice|voice\s*note|video\s*call|ntashobora\s+kuvuga|ijwi\s+ryanjye)\b",
            re.IGNORECASE,
        ),
        "Scammers increasingly pair cloned voice notes or 'cannot talk right now' excuses with urgent money requests.",
    ),
    (
        "template_placeholder_leak",
        "Unedited template or automation artifact",
        30,
        re.compile(
            r"(\[[a-z0-9_\s]{2,20}\]|\{\{[a-z0-9_\s]{1,20}\}\}|\b(as\s+an\s+ai|kindly\s+revert|do\s+the\s+needful)\b)",
            re.IGNORECASE,
        ),
        "Unfilled placeholders or stiff boilerplate can indicate an automated phishing kit or unedited AI draft.",
    ),
    (
        "zero_width_obfuscation",
        "Hidden zero-width characters",
        25,
        re.compile(r"[\u200b\u200c\u200d\ufeff]"),
        "Invisible Unicode characters are often inserted by automated spam tools to bypass text filters.",
    ),
    (
        "polished_compliance_pretext",
        "Formal security/compliance pretext",
        18,
        re.compile(
            r"\b(compliance\s+department|security\s+department|verification\s+team|account\s+verification\s+required|service\s+s[eé]curit[eé]|kugenzura\s+konti)\b",
            re.IGNORECASE,
        ),
        "AI tools make it easy for scammers to write convincing compliance-style messages without spelling errors.",
    ),
)

_AI_DISCLAIMER_BY_LANG = {
    "en": "AI-scam indicators reflect risk signals only and are never proof that a message is AI-generated or human-written. Always verify through an official channel.",
    "rw": "Ibimenyetso bya AI bigaragaza ibyago gusa, si igihamya ko ubutumwa bwanditswe na AI cyangwa umuntu. Banza ugenzure ku murongo wemewe.",
    "fr": "Les indicateurs d'arnaque par IA mesurent uniquement un risque et ne prouvent jamais qu'un message vient d'une IA ou d'un humain. Vérifiez via un canal officiel.",
}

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

    ai_indicators: list[DetectedSignal] = []
    ai_score = 0
    for sig_id, label, weight, pattern, explanation in _AI_RULES:
        match = pattern.search(cleaned)
        if match:
            ai_score += weight
            excerpt = match.group(0) if sig_id != "zero_width_obfuscation" else "[hidden-unicode]"
            ai_indicators.append(
                DetectedSignal(
                    id=sig_id,
                    label=label,
                    weight=weight,
                    matched_excerpt=excerpt,
                    explanation=explanation,
                )
            )

    capped_ai_score = min(100, ai_score)
    if capped_ai_score >= 55:
        ai_level = "high"
    elif capped_ai_score >= 20:
        ai_level = "medium"
    else:
        ai_level = "low"

    return TextAnalysisResult(
        risk_score=capped_score,
        risk_level=level,
        language=lang,
        signals=tuple(signals),
        summary=_SUMMARY_BY_LANG[level][lang],
        ai_risk_score=capped_ai_score,
        ai_risk_level=ai_level,
        ai_indicators=tuple(ai_indicators),
        ai_disclaimer=_AI_DISCLAIMER_BY_LANG[lang],
    )
