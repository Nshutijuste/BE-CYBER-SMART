"""Input guard that detects and redacts passwords, PINs, OTPs, and card numbers."""

import re
from dataclasses import dataclass

_CARD_PATTERN = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
_PIN_PATTERN = re.compile(
    r"\b(pin(?:\s+(?:code|number|is|ni|est))?\s*[:=\-]?\s*)(\d{4,8})\b",
    re.IGNORECASE,
)
_OTP_PATTERN = re.compile(
    r"\b((?:otp|one[-\s]?time\s*code|verification\s*code|6[-\s]?digit\s*code|kode)\s*(?:is|ni|est)?\s*[:=\-]?\s*)(\d{4,8})\b",
    re.IGNORECASE,
)
_PASSWORD_PATTERN = re.compile(
    r"\b((?:password|passcode|ijambobanga|mot\s*de\s*passe)(?:\s+(?:is|ni|ryanjye\s+ni|est))?\s*[:=\-]?\s*)(\S{3,64})",
    re.IGNORECASE,
)

_WARNING_BY_LANG = {
    "en": "We hid sensitive details (PIN, code, password, or card number) before checking your message. Never share real secrets anywhere.",
    "rw": "Twahishe amakuru y'ibanga (PIN, kode, ijambobanga cyangwa nimero y'ikarita) mbere yo kugenzura ubutumwa bwawe. Ntukigere utanga ibanga ryawe ahantu na hamwe.",
    "fr": "Nous avons masqué des informations sensibles (PIN, code, mot de passe ou numéro de carte) avant l'analyse. Ne partagez jamais vos vrais secrets.",
}


@dataclass(frozen=True)
class SecretGuardResult:
    sanitized_text: str
    detected_types: tuple[str, ...]
    warning_message: str | None

    @property
    def had_secrets(self) -> bool:
        return len(self.detected_types) > 0


def _luhn_valid(digits: str) -> bool:
    total = 0
    reverse = digits[::-1]
    for idx, ch in enumerate(reverse):
        n = int(ch)
        if idx % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def sanitize_user_input(text: str, language: str = "en") -> SecretGuardResult:
    detected: list[str] = []
    cleaned = text

    def _replace_card(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        if 13 <= len(digits) <= 19 and _luhn_valid(digits):
            if "card_number" not in detected:
                detected.append("card_number")
            return "[REDACTED_CARD]"
        return raw

    cleaned = _CARD_PATTERN.sub(_replace_card, cleaned)

    if _PIN_PATTERN.search(cleaned):
        detected.append("pin")
        cleaned = _PIN_PATTERN.sub(r"\1[REDACTED_PIN]", cleaned)

    if _OTP_PATTERN.search(cleaned):
        detected.append("otp")
        cleaned = _OTP_PATTERN.sub(r"\1[REDACTED_OTP]", cleaned)

    if _PASSWORD_PATTERN.search(cleaned):
        detected.append("password")
        cleaned = _PASSWORD_PATTERN.sub(r"\1[REDACTED_PASSWORD]", cleaned)

    lang = language if language in _WARNING_BY_LANG else "en"
    warning = _WARNING_BY_LANG[lang] if detected else None
    return SecretGuardResult(
        sanitized_text=cleaned,
        detected_types=tuple(detected),
        warning_message=warning,
    )
