"""Verified official emergency and telco support contacts."""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

CONTACTS_PATH = Path(__file__).resolve().parents[2] / "data" / "verified_contacts.json"


@dataclass(frozen=True)
class VerifiedContact:
    id: str
    name: str
    phone: str
    tel_href: str
    official_url: str
    role: str
    when_to_call: str


@lru_cache(maxsize=1)
def _raw_contacts() -> list[dict]:
    return json.loads(CONTACTS_PATH.read_text(encoding="utf-8"))


def list_emergency_contacts(
    *,
    category: str | None = None,
    language: str = "en",
) -> list[VerifiedContact]:
    lang = language if language in ("en", "rw", "fr") else "en"
    items: list[VerifiedContact] = []
    for entry in _raw_contacts():
        if category and category not in entry.get("categories", []):
            continue
        loc = entry.get(lang) or entry["en"]
        items.append(
            VerifiedContact(
                id=entry["id"],
                name=entry["name"],
                phone=entry["phone"],
                tel_href=entry["tel_href"],
                official_url=entry["official_url"],
                role=loc["role"],
                when_to_call=loc["when_to_call"],
            )
        )
    return items
