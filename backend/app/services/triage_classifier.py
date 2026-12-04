"""Weighted multilingual (EN/RW/FR) 5-category incident triage classifier."""

import re

from app.domain.triage import (
    DEFAULT_CONFIDENCE_THRESHOLD,
    TRIAGE_CATEGORIES,
    TriageResult,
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

_RW_HINT = re.compile(r"\b(hari|nakiriye|umuntu|telefoni|amafaranga|konti|ese|nakora|ubutumwa|nimero|byihuse)\b", re.IGNORECASE)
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
