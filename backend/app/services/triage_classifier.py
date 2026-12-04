"""Weighted multilingual (EN/RW/FR) 5-category incident triage classifier with Ollama + keyword fallback."""

import json
import logging
import re

from app.core.config import Settings, get_settings
from app.domain.triage import (
    DEFAULT_CONFIDENCE_THRESHOLD,
    TRIAGE_CATEGORIES,
    TriageResult,
)
from app.services.ollama_client import OllamaClient, OllamaError

logger = logging.getLogger(__name__)

_OLLAMA_CLASSIFY_SYSTEM_PROMPT = (
    "You are a cybersecurity triage classifier for Be Cyber Smart (Rwanda). "
    "Classify the user's message (English, Kinyarwanda, or French) into exactly one category from: "
    f"{', '.join(TRIAGE_CATEGORIES)}. "
    "Category guide: "
    "mobile_money_scam (MoMo/Airtel Money wrong transfer, fake prize fee, *182* PIN trap, QR withdrawal trap), "
    "account_hijack (WhatsApp/Gmail/Facebook/Instagram takeover, SIM swap or sudden No Service, unsolicited 6-digit OTP codes, unexpected password change), "
    "phishing_link (suspicious URL/link, fake bank/parcel/grant form asking for card, PIN, national ID, or password), "
    "extortion_or_impersonation (new WhatsApp number impersonating family/friend, loan app blackmail/edited photos, romance emergency, crypto doubling), "
    "safe_or_general (preventive safety questions, how-to questions, or vague/unclear messages). "
    'If the message is vague or lacks enough detail to identify a threat, set category to "safe_or_general" and confidence below 0.4. '
    'Respond ONLY with valid JSON: {"category": "<one_category>", "confidence": 0.0}.'
)

# (pattern, weight, human_signal_label)
_CATEGORY_SIGNALS: dict[str, tuple[tuple[str, float, str], ...]] = {
    "mobile_money_scam": (
        (r"\b(momo|mobile\s*money|airtel\s*money|mtn\s*money)\b", 2.0, "mobile_money"),
        (r"\b(by\s*mistake|yibeshye|par\s*erreur|wrong\s*transfer|kuyasubiza|rembourser)\b", 2.2, "wrong_transfer"),
        (r"\b(won|prize|lottery|natsindiye|poromosiyo|promotion|gagné|prix)\b", 2.0, "fake_prize"),
        (r"\b(delivery\s*fee|yo\s*kuyizana|frais|qr\s*code|gusikana|scanner)\b", 1.8, "fee_or_qr_trap"),
        (r"\b(\*182\*|enter\s*(my|your)?\s*pin|gushyiramo\s*pin|kwemeza\s*pin|unblock\s*(my\s*)?wallet)\b", 2.2, "pin_prompt"),
        (r"\b(kura\s*amafaranga|gukura\s*amafaranga|withdrawal)\b", 1.8, "withdrawal_trap"),
    ),
    "account_hijack": (
        (r"\b(logged\s*out|yasohotsemo|déconnecté)\b", 2.2, "unexpected_logout"),
        (r"\b(no\s*service|yabuze\s*rezo|sim\s*swap|aucun\s*service)\b", 2.5, "sudden_no_service"),
        (r"\b(6[-\s]?digit|imibare\s*6|one[-\s]?time\s*code|verification\s*code|kode\s*zo\s*kwinjira)\b", 2.0, "otp_hijack"),
        (r"\b(password\s*changed|ijambobanga.*ryahindutse|recovery\s*email|ahindura\s*imeyili)\b", 2.4, "credential_change"),
        (r"\b(logged\s*into\s*my|uwafashe\s*konti|someone\s*logged\s*in|piraté)\b", 2.2, "unauthorized_login"),
        (r"\b(not\s*trying\s*to\s*log\s*in|atari\s*jye\s*uri\s*kugerageza)\b", 2.2, "unsolicited_otp"),
    ),
    "phishing_link": (
        (r"\b(https?://|www\.|[a-z0-9-]+\.(com|net|org|rw|xyz|top|tk))\b", 2.0, "url_present"),
        (r"\b(link|urwandiko\s*ruriho\s*link|short\s*link|lien|cliquer)\b", 2.2, "suspicious_link"),
        (r"\b(account\s*(is\s*)?suspended|yahagaritswe|suspendu|blocked|verify\s*(my\s*)?(card|account))\b", 2.2, "urgency_suspension"),
        (r"\b(visa\s*card|bank\s*pin|ikarita|indangamuntu|national\s*id|nib|cvv)\b", 2.0, "credential_harvesting"),
        (r"\b(parcel|customs|ipaki|mupaka|colis|grant\s*money|inkunga)\b", 1.8, "lure_pretext"),
        (r"\b(leaked\s*video|amashusho|sign\s*in\s*with|kwinjiramo\s*na\s*password)\b", 2.2, "login_lure"),
    ),
    "extortion_or_impersonation": (
        (r"\b(new\s*(whatsapp\s*)?number|nimero\s*nshya|nouveau\s*numéro)\b", 2.2, "new_number_impersonation"),
        (r"\b(uncle|marume|relative|brother|sister|mom|dad|mama|papa)\b", 1.6, "family_impersonation"),
        (r"\b(loan\s*app|inguzanyo|threatening|kuntera\s*ubwoba|menace|edited\s*photos|amafoto\s*mabi)\b", 2.8, "extortion_threat"),
        (r"\b(stuck\s*at\s*the\s*airport|yaheze\s*ku\s*kibuga|online\s*friend|inshuti\s*nungukiye)\b", 2.4, "romance_emergency"),
        (r"\b(double\s*(my\s*)?(crypto|investment|money)|ayankubira\s*kabiri|doubler)\b", 2.5, "investment_doubling"),
        (r"\b(urgently|byihuse|before\s*5pm|pay\s*double|nishyura\s*kabiri)\b", 1.6, "payment_pressure"),
    ),
    "safe_or_general": (
        (r"\b(how\s*do\s*i|nakora\s*iki|comment\s*(puis-je|faire)|where\s*can\s*i\s*learn|ni\s*hehe\s*nakwigira)\b", 2.0, "how_to_question"),
        (r"\b(is\s*it\s*safe|ese\s*birakwiye|est-ce\s*sûr)\b", 2.2, "safety_question"),
        (r"\b(two[-\s]?step\s*verification|back\s*up|kubika\s*kopi)\b", 1.8, "preventive_topic"),
        (r"\b(not\s*sure|tutaramenya|weird\s*call|what\s*should\s*we\s*check|twabanza\s*kugenzura\s*iki)\b", 2.2, "uncertain_inquiry"),
    ),
}

_RW_HINT = re.compile(
    r"\b(hari|nakiriye|umuntu|telefoni|amafaranga|konti|ese|nakora|ubutumwa|nimero|byihuse|yanjye|nyuma|kode|imibare|yasohotsemo|gutanga|"
    r"muraho|amakuru|mfasha|ndabaza|kuki|bite|niba|ntabwo|kugira|ngo|kandi|ariko|cyangwa|umutekano|ikoranabuhanga|virusi|nshobora|ushobora|bashobora|yawe|cyabaye|ikintu|nte)\b",
    re.IGNORECASE,
)
_FR_HINT = re.compile(r"\b(bonjour|merci|quelqu'un|argent|téléphone|compte|vérifier|cliquer|numéro|urgence)\b", re.IGNORECASE)


_FALLBACK_COPY: dict[str, tuple[str, tuple[str, ...]]] = {
    "en": (
        "I'm not sure yet which threat this is. Pick one of the details below or add a bit more context so I don't guess wrong.",
        (
            "They asked me to send MoMo or enter my PIN",
            "My WhatsApp logged out or my phone lost signal",
            "I received a suspicious link asking to verify my account",
            "Someone is threatening me or asking for money on a new number",
        ),
    ),
    "rw": (
        "Sindamenya neza icyo ari cyo. Hitamo kimwe mu bisobanuro bikurikira cyangwa wongereho amakuru kugira ngo ntakubeshya.",
        (
            "Bansabye kohereza MoMo cyangwa gushyiramo PIN yanjye",
            "WhatsApp yanjye yasohotsemo cyangwa telefoni yabuze rezo",
            "Nakiriye link insaba kwemeza konti cyangwa ikarita",
            "Hari untera ubwoba cyangwa unsaba amafaranga kuri nimero nshya",
        ),
    ),
    "fr": (
        "Je ne suis pas encore sûr de la menace. Choisissez une précision ci-dessous ou ajoutez du contexte pour éviter une erreur.",
        (
            "On me demande d'envoyer du Mobile Money ou mon code PIN",
            "Mon WhatsApp s'est déconnecté ou mon téléphone n'a plus de réseau",
            "J'ai reçu un lien suspect demandant de vérifier mon compte",
            "Quelqu'un me menace ou demande de l'argent depuis un nouveau numéro",
        ),
    ),
}


def detect_language(message: str, explicit: str | None = None) -> str:
    if explicit in ("en", "rw", "fr"):
        return explicit
    if _RW_HINT.search(message):
        return "rw"
    if _FR_HINT.search(message):
        return "fr"
    return "en"


class KeywordTriageClassifier:
    """Fast, explainable 5-category triage classifier."""

    def __init__(self, threshold: float = DEFAULT_CONFIDENCE_THRESHOLD) -> None:
        self.threshold = threshold

    def classify(self, message: str, *, language: str | None = None) -> TriageResult:
        text = message.strip()
        lang = detect_language(text, language)

        scores: dict[str, float] = {cat: 0.0 for cat in TRIAGE_CATEGORIES}
        signals: dict[str, list[str]] = {cat: [] for cat in TRIAGE_CATEGORIES}

        for cat, rules in _CATEGORY_SIGNALS.items():
            for pattern, weight, label in rules:
                if re.search(pattern, text, re.IGNORECASE):
                    scores[cat] += weight
                    signals[cat].append(label)

        # Prevent preventive "how do I turn on 2FA" questions from being hijacked by "account" words.
        if scores["safe_or_general"] >= 2.0 and max(
            scores["mobile_money_scam"],
            scores["account_hijack"],
            scores["phishing_link"],
            scores["extortion_or_impersonation"],
        ) < 3.0:
            scores["safe_or_general"] += 1.5

        ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
        top_cat, top_score = ranked[0]
        second_score = ranked[1][1]

        if top_score <= 0.0:
            fallback_msg, questions = _FALLBACK_COPY[lang]
            return TriageResult(
                category="safe_or_general",
                confidence=0.25,
                needs_clarification=True,
                threshold_used=self.threshold,
                language=lang,
                matched_signals=(),
                fallback_message=fallback_msg,
                clarifying_questions=questions,
            )

        margin = max(0.0, top_score - second_score)
        confidence = min(0.98, round(0.45 + min(top_score, 6.0) * 0.07 + min(margin, 3.0) * 0.04, 2))
        needs_clarification = confidence < self.threshold or (second_score > 0 and margin < 0.8)
        fallback_msg, questions = _FALLBACK_COPY[lang] if needs_clarification else (None, ())

        return TriageResult(
            category=top_cat,
            confidence=confidence,
            needs_clarification=needs_clarification,
            threshold_used=self.threshold,
            language=lang,
            matched_signals=tuple(signals[top_cat]),
            fallback_message=fallback_msg,
            clarifying_questions=questions,
        )


def parse_ollama_classification(raw_text: str) -> tuple[str, float] | None:
    """Extract (category, confidence) from an Ollama JSON or plain-text response."""
    text = raw_text.strip()
    if text.startswith("```"):
        lines = [line for line in text.splitlines() if not line.strip().startswith("```")]
        text = "\n".join(lines).strip()

    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            cat = parsed.get("category")
            if isinstance(cat, str) and cat in TRIAGE_CATEGORIES:
                raw_conf = parsed.get("confidence", 0.75)
                try:
                    conf = float(raw_conf)
                except (TypeError, ValueError):
                    conf = 0.75
                conf = round(max(0.0, min(1.0, conf)), 2)
                return cat, conf
    except json.JSONDecodeError:
        pass

    lowered = text.lower()
    for cat in TRIAGE_CATEGORIES:
        if cat in lowered:
            return cat, 0.7
    return None


class OllamaTriageClassifier:
    """Live Ollama-backed triage classifier with automatic KeywordTriageClassifier fallback."""

    def __init__(
        self,
        client: OllamaClient | None = None,
        *,
        fallback: KeywordTriageClassifier | None = None,
        threshold: float = DEFAULT_CONFIDENCE_THRESHOLD,
    ) -> None:
        self.client = client
        self.fallback = fallback or KeywordTriageClassifier(threshold=threshold)
        self.threshold = threshold

    def classify(self, message: str, *, language: str | None = None) -> TriageResult:
        text = message.strip()
        lang = detect_language(text, language)

        if self.client is None or not self.client.is_configured:
            return self.fallback.classify(text, language=lang)

        try:
            raw = self.client.chat(
                [
                    {"role": "system", "content": _OLLAMA_CLASSIFY_SYSTEM_PROMPT},
                    {"role": "user", "content": text},
                ],
                json_mode=True,
                temperature=0.0,
            )
        except OllamaError as exc:
            logger.warning("Ollama classification unavailable, using keyword fallback: %s", exc)
            return self.fallback.classify(text, language=lang)

        parsed = parse_ollama_classification(raw)
        if parsed is None:
            logger.warning("Ollama returned unparseable classification payload, using keyword fallback.")
            return self.fallback.classify(text, language=lang)

        category, confidence = parsed
        needs_clarification = confidence < self.threshold
        fallback_msg, questions = _FALLBACK_COPY[lang] if needs_clarification else (None, ())

        keyword_result = self.fallback.classify(text, language=lang)
        matched_signals = (
            keyword_result.matched_signals if keyword_result.category == category else ()
        )
        if not matched_signals and not needs_clarification:
            matched_signals = ("ai_classified",)

        return TriageResult(
            category=category,
            confidence=confidence,
            needs_clarification=needs_clarification,
            threshold_used=self.threshold,
            language=lang,
            matched_signals=matched_signals,
            fallback_message=fallback_msg,
            clarifying_questions=questions,
        )


def build_ollama_client(settings: Settings | None = None) -> OllamaClient:
    """Construct an OllamaClient from application settings."""
    cfg = settings or get_settings()
    return OllamaClient(
        base_url=cfg.ollama_url,
        model=cfg.ollama_model,
        timeout=cfg.ollama_timeout_seconds,
    )


def build_triage_classifier(settings: Settings | None = None) -> OllamaTriageClassifier:
    """Construct the default live triage classifier (Ollama with keyword fallback)."""
    return OllamaTriageClassifier(
        client=build_ollama_client(settings),
        fallback=KeywordTriageClassifier(),
    )
