import uuid
from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import ContentAudience, ContentItem, ContentTranslation

REVIEWER = uuid.UUID("5f0c4d1e-8a77-4a0e-9d3b-0f3e2a1b9c11")


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    tables = [ContentItem.__table__, ContentAudience.__table__, ContentTranslation.__table__]
    Base.metadata.create_all(engine, tables=tables)
    with Session(engine) as session:
        yield session
    engine.dispose()


def item(slug="never-share-your-code", kind="lesson", audiences=("general",), **extra):
    return ContentItem(
        kind=kind,
        slug=slug,
        topic="accounts",
        audiences=[ContentAudience(audience=a) for a in audiences],
        **extra,
    )


def words(language="en", **extra):
    return ContentTranslation(
        language=language, title="A title", summary="A summary", body="Some text", **extra
    )


def save(db, *objects):
    db.add_all(objects)
    db.commit()


def test_an_item_with_audiences_and_translations_is_read_back(db):
    lesson = item(audiences=("general", "elderly", "youth"))
    lesson.translations = [words("en"), words("fr")]
    save(db, lesson)
    found = db.scalars(select(ContentItem)).one()
    assert sorted(a.audience for a in found.audiences) == ["elderly", "general", "youth"]
    assert sorted(t.language for t in found.translations) == ["en", "fr"]


def test_new_words_start_as_a_draft_at_version_one(db):
    lesson = item()
    lesson.translations = [words()]
    save(db, lesson)
    text = db.scalars(select(ContentTranslation)).one()
    assert (text.status, text.version) == ("draft", 1)
    assert text.reviewed_by is None and text.published_at is None


def test_a_slug_is_unique_inside_its_kind_only(db):
    save(db, item(slug="same", kind="lesson"))
    save(db, item(slug="same", kind="scam"))  # another kind may reuse it
    db.add(item(slug="same", kind="lesson"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_an_unknown_kind_is_refused(db):
    db.add(item(kind="meme"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_an_unknown_audience_is_refused(db):
    db.add(item(audiences=("everybody",)))
    with pytest.raises(IntegrityError):
        db.commit()


def test_an_item_has_one_text_per_language(db):
    lesson = item()
    lesson.translations = [words("en"), words("en")]
    db.add(lesson)
    with pytest.raises(IntegrityError):
        db.commit()


def test_an_unknown_status_is_refused(db):
    lesson = item()
    lesson.translations = [words(status="approved")]
    db.add(lesson)
    with pytest.raises(IntegrityError):
        db.commit()


def test_published_words_must_name_a_reviewer_and_a_time(db):
    lesson = item()
    lesson.translations = [words(status="published")]
    db.add(lesson)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()

    good = item(slug="reviewed")
    good.translations = [
        words(status="published", reviewed_by=REVIEWER, published_at=datetime.now(UTC))
    ]
    save(db, good)
    assert db.scalars(select(ContentTranslation)).one().status == "published"


def test_deleting_an_item_removes_its_words_and_audiences(db):
    lesson = item(audiences=("general", "elderly"))
    lesson.translations = [words("en"), words("rw")]
    save(db, lesson)
    db.delete(db.scalars(select(ContentItem)).one())
    db.commit()
    assert db.scalars(select(ContentTranslation)).all() == []
    assert db.scalars(select(ContentAudience)).all() == []
