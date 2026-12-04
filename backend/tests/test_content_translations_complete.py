from __future__ import annotations

from pathlib import Path

from app.services.content_loader import load_content

CONTENT_ROOT = Path(__file__).resolve().parents[2] / "content"


def test_all_content_has_complete_en_rw_fr_translations_and_week8_counts() -> None:
    result = load_content(CONTENT_ROOT)
    assert not result.problems
    items = result.sources
    lessons = [i for i in items if i.kind == "lesson"]
    scams = [i for i in items if i.kind == "scam"]

    assert len(scams) >= 30

    audiences_present = {aud for lesson in lessons for aud in lesson.audiences}
    assert {"elderly", "youth", "parents"}.issubset(audiences_present)

    for item in items:
        assert set(item.texts.keys()) == {"en", "rw", "fr"}, f"Missing translation in {item.kind}/{item.slug}"
        for lang, txt in item.texts.items():
            assert txt.status == "published", f"{item.kind}/{item.slug}/{lang} is not published"
            assert txt.title.strip()
            assert txt.summary.strip()
            assert txt.body.strip()
