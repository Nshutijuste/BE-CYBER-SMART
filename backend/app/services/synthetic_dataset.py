"""Deterministic synthetic scam & lookalike dataset generator (zero real PII)."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import json
from pathlib import Path
import random
import re

DEFAULT_DATASET_PATH = Path(__file__).resolve().parents[2] / "data" / "synthetic_scam_dataset.jsonl"

_OFFICIAL_DOMAINS = (
    ("mtn", "mtn.co.rw"),
    ("irembo", "irembo.gov.rw"),
    ("bk", "bk.rw"),
    ("rra", "rra.gov.rw"),
    ("airtel", "airtel.co.rw"),
)

_LOOKALIKE_TEMPLATES: tuple[tuple[str, str, str], ...] = (
    ("mtn", "http://mtn-momo-verify.{tld}/login", "brand_hyphen"),
    ("mtn", "https://rn0m0-mtn-support.{tld}/confirm", "homoglyph_digit"),
    ("irembo", "http://irembo-gov-rw.{tld}/kyc", "brand_hyphen"),
    ("irembo", "https://xn--iremb0-gov.{tld}/verify", "punycode"),
    ("bk", "http://bk-rw-security.{tld}/unlock", "brand_hyphen"),
    ("rra", "https://rra-tax-refund.{tld}/claim", "brand_hyphen"),
    ("airtel", "http://airtel-money-bonus.{tld}/otp", "brand_hyphen"),
    ("momo", "https://xn--m0m0-pay-rw.{tld}/prize", "punycode"),
)

_SUSPICIOUS_TLDS = ("xyz", "top", "click", "tk", "icu", "buzz")

_BENIGN_MESSAGES: tuple[tuple[str, str, str | None], ...] = (
    ("en", "Good morning, remember to bring your notebook to the digital safety workshop at 2pm.", None),
    ("en", "You can renew your civil status certificate directly on https://irembo.gov.rw.", "https://irembo.gov.rw"),
    ("en", "Official MTN Rwanda tariffs and bundles are listed on https://mtn.co.rw.", "https://mtn.co.rw"),
    ("en", "Your Bank of Kigali statement is available inside the official app or https://bk.rw.", "https://bk.rw"),
    ("rw", "Mwaramutse, muribukijwe ko inama y'umutekano ikorera ku biro by'umurenge saa munani.", None),
    ("rw", "Serivisi za Leta zose ziboneka ku rubuga rwemewe https://irembo.gov.rw.", "https://irembo.gov.rw"),
    ("rw", "Amakuru ya RRA yerekeye imisoro ushobora kuyasanga kuri https://rra.gov.rw.", "https://rra.gov.rw"),
    ("fr", "Bonjour, la réunion communautaire sur la cybersécurité commence à 14h.", None),
    ("fr", "Consultez vos démarches administratives officielles sur https://irembo.gov.rw.", "https://irembo.gov.rw"),
    ("fr", "Les offres officielles Airtel Rwanda sont publiées sur https://airtel.co.rw.", "https://airtel.co.rw"),
)

_CLASSIC_SCAM_MESSAGES: tuple[tuple[str, str], ...] = (
    ("en", "URGENT: Your MTN MoMo account is suspended. Send your 4-digit PIN immediately to avoid closure."),
    ("en", "Congratulations! You won a MoMo prize of 250,000 RWF. Pay a small delivery fee first."),
    ("en", "I sent 45,000 RWF to your number by mistake. Please refund it quickly before 5pm."),
    ("rw", "BYIHUSE: Konti yawe ya MoMo yahagaritswe. Ohereza PIN yawe ako kanya kugira ngo idafungwa."),
    ("rw", "Watsindiye igihembo cya poromosiyo ya 150,000 RWF! Ohereza amafaranga yo kuyizana."),
    ("rw", "Nshuti yibeshye yohereje amafaranga kuri nimero yawe, nyabuneka kuyasubiza byihuse."),
    ("fr", "URGENT : Votre compte MoMo est suspendu. Envoyez votre code OTP immédiatement."),
    ("fr", "Félicitations, vous avez gagné un prix ! Payez les frais de dossier pour le recevoir."),
)


@dataclass(frozen=True)
class SyntheticSample:
    id: str
    split: str  # "train" | "test"
    label: int  # 0 = benign, 1 = scam
    category: str  # "benign" | "classic_scam" | "lookalike_scam"
    language: str
    text: str
    url: str | None
    lookalike_target: str | None
    lookalike_technique: str | None
    features: dict[str, float | int]


def extract_sample_features(text: str, url: str | None = None) -> dict[str, float | int]:
    """Extract deterministic numeric features for ML baseline & Isolation Forest training."""
    lower = text.lower()
    has_url = 1 if (url or "http://" in lower or "https://" in lower) else 0
    has_pin_otp = 1 if re.search(r"\b(pin|otp|password|ijambobanga|code)\b", lower) else 0
    has_urgency = 1 if re.search(r"\b(urgent|byihuse|immediately|ako kanya|suspended|yahagaritswe|before 5pm)\b", lower) else 0
    has_money_lure = 1 if re.search(r"\b(won|prize|refund|delivery fee|watsindiye|igihembo|kuyasubiza|gagné)\b", lower) else 0
    has_zero_width = 1 if re.search(r"[\u200b\u200c\u200d\ufeff]", text) else 0
    has_punycode = 1 if "xn--" in (url or lower) else 0
    has_suspicious_tld = 1 if re.search(r"\.(xyz|top|click|tk|icu|buzz)\b", (url or lower)) else 0
    has_http_plain = 1 if "http://" in (url or lower) else 0
    digit_count = sum(1 for ch in text if ch.isdigit())
    return {
        "length": len(text),
        "digit_count": digit_count,
        "has_url": has_url,
        "has_pin_otp": has_pin_otp,
        "has_urgency": has_urgency,
        "has_money_lure": has_money_lure,
        "has_zero_width": has_zero_width,
        "has_punycode": has_punycode,
        "has_suspicious_tld": has_suspicious_tld,
        "has_http_plain": has_http_plain,
    }


def generate_synthetic_dataset(
    *,
    seed: int = 42,
    samples_per_class: int = 80,
) -> list[SyntheticSample]:
    """Generate a balanced synthetic dataset (benign, classic_scam, lookalike_scam)."""
    rng = random.Random(seed)
    records: list[SyntheticSample] = []

    # 1. Benign samples
    for idx in range(samples_per_class):
        lang, msg, url = _BENIGN_MESSAGES[idx % len(_BENIGN_MESSAGES)]
        split = "test" if idx % 4 == 0 else "train"
        records.append(
            SyntheticSample(
                id=f"syn-benign-{idx + 1:03d}",
                split=split,
                label=0,
                category="benign",
                language=lang,
                text=msg,
                url=url,
                lookalike_target=None,
                lookalike_technique=None,
                features=extract_sample_features(msg, url),
            )
        )

    # 2. Classic scam samples
    for idx in range(samples_per_class):
        lang, msg = _CLASSIC_SCAM_MESSAGES[idx % len(_CLASSIC_SCAM_MESSAGES)]
        split = "test" if idx % 4 == 0 else "train"
        records.append(
            SyntheticSample(
                id=f"syn-scam-{idx + 1:03d}",
                split=split,
                label=1,
                category="classic_scam",
                language=lang,
                text=msg,
                url=None,
                lookalike_target=None,
                lookalike_technique=None,
                features=extract_sample_features(msg, None),
            )
        )

    # 3. Lookalike & obfuscated scam samples
    for idx in range(samples_per_class):
        target, url_tpl, technique = _LOOKALIKE_TEMPLATES[idx % len(_LOOKALIKE_TEMPLATES)]
        tld = _SUSPICIOUS_TLDS[idx % len(_SUSPICIOUS_TLDS)]
        fake_url = url_tpl.format(tld=tld)
        lang = ("en", "rw", "fr")[idx % 3]

        if idx % 5 == 0:
            technique = "zero_width"
            if lang == "rw":
                msg = f"M\u200bTN MoMo: Emeza P\u200bIN yawe kuri {fake_url} byihuse."
            elif lang == "fr":
                msg = f"Alerte {target.upper()}: confirmez votre O\u200bTP sur {fake_url}."
            else:
                msg = f"Urgent {target.upper()} security notice: verify P\u200bIN at {fake_url}."
        else:
            if lang == "rw":
                msg = f"Ibutsa rya {target.upper()}: Konti yawe irafunze, kanda {fake_url} ushyiremo PIN."
            elif lang == "fr":
                msg = f"Alerte {target.upper()} : vérifiez votre compte sur {fake_url} immédiatement."
            else:
                msg = f"URGENT {target.upper()} notice: confirm your account at {fake_url} within 15 minutes."

        split = "test" if idx % 4 == 0 else "train"
        records.append(
            SyntheticSample(
                id=f"syn-lookalike-{idx + 1:03d}",
                split=split,
                label=1,
                category="lookalike_scam",
                language=lang,
                text=msg,
                url=fake_url,
                lookalike_target=target,
                lookalike_technique=technique,
                features=extract_sample_features(msg, fake_url),
            )
        )

    rng.shuffle(records)
    return records


def save_synthetic_dataset(
    records: list[SyntheticSample],
    output_path: Path = DEFAULT_DATASET_PATH,
) -> Path:
    """Persist synthetic dataset as JSONL."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(asdict(rec), ensure_ascii=False) + "\n")
    return output_path


def summarize_dataset(records: list[SyntheticSample]) -> dict:
    """Return aggregate counts and sample lookalike examples."""
    by_category: dict[str, int] = {}
    by_language: dict[str, int] = {}
    by_split: dict[str, int] = {}
    by_technique: dict[str, int] = {}

    for rec in records:
        by_category[rec.category] = by_category.get(rec.category, 0) + 1
        by_language[rec.language] = by_language.get(rec.language, 0) + 1
        by_split[rec.split] = by_split.get(rec.split, 0) + 1
        if rec.lookalike_technique:
            by_technique[rec.lookalike_technique] = by_technique.get(rec.lookalike_technique, 0) + 1

    lookalike_examples = [
        {
            "id": r.id,
            "language": r.language,
            "lookalike_target": r.lookalike_target,
            "lookalike_technique": r.lookalike_technique,
            "url": r.url,
            "text": r.text,
        }
        for r in records
        if r.category == "lookalike_scam"
    ][:6]

    return {
        "total": len(records),
        "by_category": by_category,
        "by_language": by_language,
        "by_split": by_split,
        "by_lookalike_technique": by_technique,
        "lookalike_examples": lookalike_examples,
    }
