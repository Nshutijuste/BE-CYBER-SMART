"""Zero-storage breach checker using HIBP k-anonymity range API (no passwords or emails stored)."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

import httpx

_HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/{prefix}"
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_COMMON_WEAK_PASSWORDS = {
    "123456",
    "12345678",
    "password",
    "qwerty",
    "111111",
    "123456789",
    "admin",
    "letmein",
    "rwanda123",
    "momo1234",
}


@dataclass(frozen=True)
class BreachCheckResult:
    kind: str  # "password" | "email"
    breached: bool
    exposure_count: int
    risk_level: str  # "low" | "medium" | "high"
    source: str  # "hibp_k_anonymity" | "offline_fallback" | "hygiene_check"
    data_stored: bool
    masked_target: str
    k_anonymity_prefix: str | None
    summary: str
    recommendations: list[str] = field(default_factory=list)
    hibp_url: str = "https://haveibeenpwned.com/"


def _loc(lang: str, en: str, rw: str, fr: str) -> str:
    if lang == "rw":
        return rw
    if lang == "fr":
        return fr
    return en


def _fetch_hibp_range(prefix: str, timeout: float = 6.0) -> str | None:
    try:
        with httpx.Client(timeout=timeout, follow_redirects=False) as client:
            resp = client.get(
                _HIBP_RANGE_URL.format(prefix=prefix),
                headers={"Add-Padding": "true", "User-Agent": "BeCyberSmart-BreachCheck"},
            )
        if resp.status_code == 200:
            return resp.text
    except (httpx.HTTPError, ValueError, OSError):
        return None
    return None


def check_password_breach(
    password: str,
    *,
    language: str = "en",
    range_fetcher=None,
) -> BreachCheckResult:
    """Check if a password appears in known breaches via 5-char SHA-1 k-anonymity; never store it."""
    lang = language if language in {"en", "rw", "fr"} else "en"
    digest = hashlib.sha1(password.encode("utf-8")).hexdigest().upper()
    prefix, suffix = digest[:5], digest[5:]

    fetcher = range_fetcher or _fetch_hibp_range
    range_body = fetcher(prefix)
    if range_body is not None:
        exposure_count = 0
        for line in range_body.splitlines():
            parts = line.strip().split(":")
            if len(parts) == 2 and parts[0].upper() == suffix:
                exposure_count = int(parts[1])
                break

        breached = exposure_count > 0
        risk_level = "high" if exposure_count >= 10 else "medium" if breached else "low"
        if breached:
            summary = _loc(
                lang,
                f"This password appeared {exposure_count:,} time(s) in known data breaches. Stop using it immediately.",
                f"Iri jambo ry'ibanga ryagaragaye inshuro {exposure_count:,} mu makuru yibwe. Rihindure ako kanya.",
                f"Ce mot de passe apparaît {exposure_count:,} fois dans des fuites connues. Changez-le immédiatement.",
            )
        else:
            summary = _loc(
                lang,
                "Not found in known HIBP password breaches. Keep using a unique password + 2FA.",
                "Ntabwo ryagaragaye mu magambo y'ibanga yibwe azwi. Komeza ukoreshe ijambo ryihariye na 2FA.",
                "Absent des fuites connues HIBP. Continuez d'utiliser un mot de passe unique + 2FA.",
            )
        source = "hibp_k_anonymity"
    else:
        is_common = password.strip().lower() in _COMMON_WEAK_PASSWORDS or len(password) < 8
        breached = is_common
        exposure_count = 1 if is_common else 0
        risk_level = "high" if is_common else "low"
        source = "offline_fallback"
        summary = (
            _loc(
                lang,
                "Could not reach HIBP range API, and local checks show this password is too common or short.",
                "Ntibyakunze kugera kuri HIBP, kandi igenzura ry'imbere ryerekanye ko iri jambo ry'ibanga ryoroshye cyane.",
                "API HIBP inaccessible ; les contrôles locaux montrent un mot de passe trop faible ou courant.",
            )
            if is_common
            else _loc(
                lang,
                "HIBP range API is temporarily unreachable; no weak-password pattern detected locally.",
                "API ya HIBP ntibonetse ubu; nta kibazo cyoroshye cyagaragaye mu igenzura ry'imbere.",
                "API HIBP temporairement inaccessible ; aucun motif faible détecté localement.",
            )
        )

    recommendations = [
        _loc(
            lang,
            "Never reuse the same password across MoMo, banking, email, and social media.",
            "Ntugakoreshe ijambo ry'ibanga rimwe kuri MoMo, banki, imeyili n'imbuga nkoranyambaga.",
            "Ne réutilisez jamais le même mot de passe entre banque, email et réseaux sociaux.",
        ),
        _loc(
            lang,
            "Turn on two-factor authentication (2FA) using an authenticator app.",
            "Fungura uburyo bwo kwemeza kabiri (2FA) ukoresheje porogaramu ya authenticator.",
            "Activez la double authentification (2FA) via une application d'authentification.",
        ),
    ]

    return BreachCheckResult(
        kind="password",
        breached=breached,
        exposure_count=exposure_count,
        risk_level=risk_level,
        source=source,
        data_stored=False,
        masked_target="••••••••",
        k_anonymity_prefix=prefix,
        summary=summary,
        recommendations=recommendations,
        hibp_url="https://haveibeenpwned.com/Passwords",
    )


def check_email_breach(email: str, *, language: str = "en") -> BreachCheckResult:
    """Provide zero-storage email breach hygiene guidance and direct HIBP lookup link."""
    lang = language if language in {"en", "rw", "fr"} else "en"
    cleaned = email.strip()
    if not _EMAIL_RE.match(cleaned):
        raise ValueError("Please enter a valid email address.")

    local, domain = cleaned.split("@", 1)
    masked = f"{local[0]}***@{domain}" if len(local) > 1 else f"*@{domain}"

    return BreachCheckResult(
        kind="email",
        breached=False,
        exposure_count=0,
        risk_level="low",
        source="hygiene_check",
        data_stored=False,
        masked_target=masked,
        k_anonymity_prefix=None,
        summary=_loc(
            lang,
            f"Zero data stored for {masked}. Open Have I Been Pwned directly to check public breach lists for this address.",
            f"Nta makuru yabitswe kuri {masked}. Fungura Have I Been Pwned kugira ngo ugenzure niba iyi imeyili yarigeze isohoka.",
            f"Aucune donnée enregistrée pour {masked}. Ouvrez Have I Been Pwned pour vérifier les fuites publiques.",
        ),
        recommendations=[
            _loc(
                lang,
                "If your email appears in a breach, change its password and any account that shared it.",
                "Niba imeyili yawe yaribwe, hindura ijambo ryayo ry'ibanga n'izindi konti zose zariho.",
                "Si votre email apparaît dans une fuite, changez son mot de passe et ceux des comptes associés.",
            ),
            _loc(
                lang,
                "Watch out for follow-up phishing emails pretending to be security alerts.",
                "Witondere imeyili z'uburiganya zikurikiraho ziyitirira ubutumwa bw'umutekano.",
                "Méfiez-vous des emails de phishing se faisant passer pour des alertes de sécurité.",
            ),
        ],
        hibp_url="https://haveibeenpwned.com/",
    )
