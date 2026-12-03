import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.db.base import Base
from app.db.models.kb import KbChunk
from app.main import app
from app.services.kb_loader import build_kb_drafts, sync_kb_chunks
from app.services.retrieval import KbRetriever


@pytest.fixture
def kb_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[KbChunk.__table__])
    with Session(engine) as session:
        drafts = build_kb_drafts()
        sync_kb_chunks(session, drafts)
        session.commit()
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_retriever_finds_relevant_english_and_kinyarwanda_chunks(kb_db):
    retriever = KbRetriever()

    en_hits = retriever.search(kb_db, "Someone wants my one-time code and MoMo PIN", language="en", limit=3)
    assert len(en_hits) == 3
    assert all(hit.language == "en" for hit in en_hits)
    assert all(0.0 < hit.score <= 1.0 for hit in en_hits)
    assert en_hits[0].score >= en_hits[1].score >= en_hits[2].score

    rw_hits = retriever.search(kb_db, "kode y'imibare 6 kuri WhatsApp", language="rw", limit=3)
    assert len(rw_hits) == 3
    assert all(hit.language == "rw" for hit in rw_hits)


def test_triage_search_endpoint_returns_matches(kb_db):
    client = TestClient(app)
    res = client.get("/api/v1/triage/search", params={"q": "SIM swap no service", "lang": "en", "limit": 3})
    assert res.status_code == 200
    body = res.json()
    assert body["count"] == 3
    assert body["below_threshold"] is False
    assert body["fallback_message"] is None
    assert body["language"] == "en"
    assert any("sim-swap" in item["source_slug"] or "account_hijack" in item["source_slug"] for item in body["results"])


def test_triage_search_below_threshold_returns_fallback(kb_db):
    client = TestClient(app)
    res = client.get("/api/v1/triage/search", params={"q": "zzqxxyy", "lang": "en", "min_score": 0.5})
    assert res.status_code == 200
    body = res.json()
    assert body["count"] == 0
    assert body["below_threshold"] is True
    assert "not sure" in (body["fallback_message"] or "").lower()
