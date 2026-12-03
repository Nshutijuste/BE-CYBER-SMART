"""Loader for the four guided incident response flows (EN/RW/FR)."""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

FLOWS_PATH = Path(__file__).resolve().parents[2] / "data" / "guided_flows.json"


@dataclass(frozen=True)
class FlowStep:
    id: str
    title: str
    instruction: str
    warning: str


@dataclass(frozen=True)
class GuidedFlow:
    category: str
    language: str
    urgency: str
    title: str
    summary: str
    steps: tuple[FlowStep, ...]
    learn_links: tuple[str, ...]


@lru_cache(maxsize=1)
def _raw_flows() -> dict:
    return json.loads(FLOWS_PATH.read_text(encoding="utf-8"))


def list_guided_flows(language: str = "en") -> list[GuidedFlow]:
    lang = language if language in ("en", "rw", "fr") else "en"
    return [get_guided_flow(cat, language=lang) for cat in _raw_flows()]  # type: ignore[misc]


def get_guided_flow(category: str, *, language: str = "en") -> GuidedFlow | None:
    entry = _raw_flows().get(category)
    if entry is None:
        return None
    lang = language if language in ("en", "rw", "fr") else "en"
    localized = entry.get(lang) or entry["en"]
    steps = tuple(
        FlowStep(
            id=s["id"],
            title=s["title"],
            instruction=s["instruction"],
            warning=s["warning"],
        )
        for s in localized["steps"]
    )
    return GuidedFlow(
        category=category,
        language=lang,
        urgency=entry["urgency"],
        title=localized["title"],
        summary=localized["summary"],
        steps=steps,
        learn_links=tuple(entry.get("learn_links", [])),
    )
