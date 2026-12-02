import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import ContentAudience, ContentItem, ContentTranslation
from app.services.content_importer import ReviewerRequiredError, sync_content
from app.services.content_loader import ContentSource, TextSource

T0 = datetime(2026, 11, 20, 12, 0, tzinfo=UTC)
REVIEWER = uuid.uuid4()


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(
        engine, tables=[ContentItem.__table__, ContentAudience.__table__, ContentTranslation.__table__]
    )
    with Session(engine) as session:
        yield session
    engine.dispose()


def text(language="en", status="draft", body="Body\n", title="Title"):
    return TextSource(language, title, "Summary", body, status, f"content/lessons/a/{language}.md")


def source(slug="a", topic="accounts", audiences=("general",), texts=None):
    return ContentSource("lesson", slug, topic, tuple(audiences), texts or {"en": text()})


def run(db, sources, reviewer=None, now=T0):
    report = sync_content(db, sources, reviewer_id=reviewer, now=now)
    db.commit()
    return report


def rows(db):
    return db.scalars(select(ContentTranslation).order_by(ContentTranslation.language)).all()


def test_a_new_item_is_created_with_its_audiences_and_texts(db):
    report = run(db, [source(audiences=("general", "elderly"), texts={"en": text(), "fr": text("fr")})])
    assert (report.items_created, report.texts_created) == (1, 2)
    item = db.scalars(select(ContentItem)).one()
    assert (item.kind, item.slug, item.topic) == ("lesson", "a", "accounts")
    assert sorted(a.audience for a in item.audiences) == ["elderly", "general"]
    assert [(t.language, t.status, t.version) for t in rows(db)] == [("en", "draft", 1), ("fr", "draft", 1)]
    assert all(t.reviewed_by is None and t.published_at is None for t in rows(db))


def test_running_twice_changes_nothing(db):
    run(db, [source()])
    report = run(db, [source()], now=T0 + timedelta(days=1))
    assert (report.items_created, report.texts_created, report.texts_updated, report.texts_unchanged) == (0, 0, 0, 1)
    assert rows(db)[0].version == 1


def test_a_changed_text_is_updated_and_its_version_goes_up(db):
    run(db, [source()])
    report = run(db, [source(texts={"en": text(body="New body\n")})], now=T0 + timedelta(days=1))
    assert report.texts_updated == 1
    row = rows(db)[0]
    assert (row.body, row.version) == ("New body\n", 2)


def test_a_new_language_can_be_added_later(db):
    run(db, [source()])
    report = run(db, [source(texts={"en": text(), "rw": text("rw", "in_review")})])
    assert (report.texts_created, report.texts_unchanged) == (1, 1)
    assert [(t.language, t.status) for t in rows(db)] == [("en", "draft"), ("rw", "in_review")]


def test_published_text_needs_a_named_reviewer_and_nothing_is_kept_otherwise(db):
    with pytest.raises(ReviewerRequiredError):
        sync_content(db, [source(texts={"en": text(status="published")})], reviewer_id=None, now=T0)
    db.rollback()
    assert db.scalars(select(ContentItem)).all() == []


def test_published_text_records_the_reviewer_and_the_time(db):
    run(db, [source(texts={"en": text(status="published")})], reviewer=REVIEWER)
    row = rows(db)[0]
    assert row.status == "published"
    assert row.reviewed_by == REVIEWER
    assert row.published_at.replace(tzinfo=UTC) == T0


def test_unchanged_published_text_needs_no_reviewer_on_a_later_run(db):
    run(db, [source(texts={"en": text(status="published")})], reviewer=REVIEWER)
    report = run(db, [source(texts={"en": text(status="published")})], reviewer=None)
    assert report.texts_unchanged == 1


def test_taking_a_text_back_to_draft_clears_the_review(db):
    run(db, [source(texts={"en": text(status="published")})], reviewer=REVIEWER)
    run(db, [source(texts={"en": text(status="draft")})])
    row = rows(db)[0]
    assert (row.status, row.reviewed_by, row.published_at, row.version) == ("draft", None, None, 2)


def test_audiences_and_topic_follow_the_files(db):
    run(db, [source(audiences=("general", "elderly"))])
    run(db, [source(topic="mobile-money", audiences=("elderly", "youth"))])
    item = db.scalars(select(ContentItem)).one()
    assert item.topic == "mobile-money"
    assert sorted(a.audience for a in item.audiences) == ["elderly", "youth"]


def test_items_that_have_no_file_are_left_alone(db):
    run(db, [source(slug="old-one"), source(slug="other")])
    run(db, [source(slug="other")])
    assert sorted(i.slug for i in db.scalars(select(ContentItem))) == ["old-one", "other"]
