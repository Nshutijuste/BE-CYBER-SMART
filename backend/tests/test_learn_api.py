import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.content_deps import get_content_repository
from app.db.base import Base
from app.db.models import ContentAudience, ContentItem, ContentTranslation
from app.main import app
from app.repositories.content_repository import SqlContentRepository

T0 = datetime(2026, 11, 20, 12, 0, tzinfo=UTC)
COUNTER = {"n": 0}


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    tables = [ContentItem.__table__, ContentAudience.__table__, ContentTranslation.__table__]
    Base.metadata.create_all(engine, tables=tables)
    with Session(engine) as session:
        app.dependency_overrides[get_content_repository] = lambda: SqlContentRepository(session)
        yield session
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def client(db):
    return TestClient(app)


def add(db, slug, *, kind="lesson", topic="accounts", audiences=("general",), texts=None):
    """texts: {language: (title, status)}"""
    COUNTER["n"] += 1
    translations = []
    for language, (title, status) in (texts or {"en": (f"Title {slug}", "published")}).items():
        live = status == "published"
        translations.append(
            ContentTranslation(
                language=language,
                title=title,
                summary=f"Summary of {title}",
                body=f"Body of {title}",
                status=status,
                reviewed_by=uuid.uuid4() if live else None,
                published_at=T0 if live else None,
            )
        )
    db.add(
        ContentItem(
            kind=kind,
            slug=slug,
            topic=topic,
            created_at=T0 + timedelta(minutes=COUNTER["n"]),
            audiences=[ContentAudience(audience=a) for a in audiences],
            translations=translations,
        )
    )
    db.commit()


def slugs(response):
    return [item["slug"] for item in response.json()["items"]]


def test_the_list_shows_only_published_text(client, db):
    add(db, "live")
    add(db, "draft", texts={"en": ("Draft", "draft")})
    add(db, "waiting", texts={"en": ("Waiting", "in_review")})
    response = client.get("/api/v1/learn/lessons")
    assert response.status_code == 200
    assert slugs(response) == ["live"]
    assert response.json()["count"] == 1


def test_the_visitors_language_is_used_when_it_is_published(client, db):
    add(db, "a", texts={"en": ("English", "published"), "fr": ("Français", "published")})
    item = client.get("/api/v1/learn/lessons?lang=fr").json()["items"][0]
    assert (item["title"], item["language"], item["fallback"]) == ("Français", "fr", False)


def test_english_is_shown_and_marked_when_the_language_is_not_ready(client, db):
    add(db, "a", texts={"en": ("English", "published"), "rw": ("Ikinyarwanda", "in_review")})
    item = client.get("/api/v1/learn/lessons?lang=rw").json()["items"][0]
    assert (item["title"], item["language"], item["fallback"]) == ("English", "en", True)


def test_nothing_is_shown_when_neither_the_language_nor_english_is_published(client, db):
    add(db, "a", texts={"fr": ("Français", "published")})
    assert slugs(client.get("/api/v1/learn/lessons?lang=rw")) == []


def test_filters_by_audience_and_topic(client, db):
    add(db, "elders-accounts", audiences=("elderly",), topic="accounts")
    add(db, "youth-accounts", audiences=("youth", "general"), topic="accounts")
    add(db, "elders-money", audiences=("elderly",), topic="mobile-money")
    assert slugs(client.get("/api/v1/learn/lessons?audience=elderly")) == ["elders-accounts", "elders-money"]
    assert slugs(client.get("/api/v1/learn/lessons?topic=accounts")) == ["elders-accounts", "youth-accounts"]
    assert slugs(client.get("/api/v1/learn/lessons?audience=elderly&topic=mobile-money")) == ["elders-money"]


def test_kinds_are_kept_apart(client, db):
    add(db, "a-lesson", kind="lesson")
    add(db, "a-scam", kind="scam")
    assert slugs(client.get("/api/v1/learn/lessons")) == ["a-lesson"]
    assert slugs(client.get("/api/v1/learn/scams")) == ["a-scam"]


def test_the_list_is_in_a_steady_order(client, db):
    for slug in ("first", "second", "third"):
        add(db, slug)
    assert slugs(client.get("/api/v1/learn/lessons")) == ["first", "second", "third"]


def test_one_lesson_comes_with_its_body(client, db):
    add(db, "a", texts={"en": ("English", "published")})
    data = client.get("/api/v1/learn/lessons/a").json()
    assert data["body"] == "Body of English" and data["title"] == "English"
    assert data["published_at"].startswith("2026-11-20")


def test_a_draft_or_unknown_lesson_is_not_found(client, db):
    add(db, "draft", texts={"en": ("Draft", "draft")})
    for slug in ("draft", "nothing-here"):
        response = client.get(f"/api/v1/learn/lessons/{slug}")
        assert (response.status_code, response.json()["error"]["code"]) == (404, "not_found")


def test_an_unknown_kind_is_not_found(client, db):
    assert client.get("/api/v1/learn/memes").status_code == 404
    assert client.get("/api/v1/learn/memes/a").status_code == 404


@pytest.mark.parametrize(
    "query", ["?lang=de", "?lang=EN", "?audience=everybody", "?topic=Bad_Topic", "?topic=" + "x" * 51]
)
def test_odd_filters_are_refused(client, db, query):
    assert client.get("/api/v1/learn/lessons" + query).status_code == 422


@pytest.mark.parametrize("slug", ["Has-Capitals", "has_underscore", "a" * 101, "dot.dot"])
def test_odd_slugs_are_refused(client, db, slug):
    assert client.get(f"/api/v1/learn/lessons/{slug}").status_code == 422


def test_the_answer_never_shows_status_reviewer_or_ids(client, db):
    add(db, "a")
    listed = client.get("/api/v1/learn/lessons").json()["items"][0]
    detail = client.get("/api/v1/learn/lessons/a").json()
    assert set(listed) == {"slug", "topic", "audiences", "language", "fallback", "title", "summary"}
    assert set(detail) == set(listed) | {"body", "published_at"}


def test_anyone_may_read_and_the_answer_can_be_cached(client, db):
    add(db, "a")
    for path in ("/api/v1/learn/lessons", "/api/v1/learn/lessons/a"):
        response = client.get(path)  # no cookies, no login
        assert response.status_code == 200
        assert response.headers["cache-control"] == "public, max-age=300"
