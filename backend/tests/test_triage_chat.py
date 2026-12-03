import json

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


@pytest.fixture
def chat_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[KbChunk.__table__])
    with Session(engine) as session:
        sync_kb_chunks(session, build_kb_drafts())
        session.commit()
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = "message"
        data_line = "{}"
        for line in block.splitlines():
            if line.startswith("event: "):
                event_name = line[7:].strip()
            elif line.startswith("data: "):
                data_line = line[6:].strip()
        events.append((event_name, json.loads(data_line)))
    return events


def test_chat_stream_emits_meta_tokens_and_done(chat_db):
    client = TestClient(app)
    res = client.post(
        "/api/v1/triage/chat/stream",
        json={"message": "Someone sent me 50,000 RWF by mistake on MoMo and wants a refund."},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")

    events = _parse_sse(res.text)
    assert events[0][0] == "meta"
    assert events[-1][0] == "done"

    meta = events[0][1]
    assert meta["category"] == "mobile_money_scam"
    assert meta["needs_clarification"] is False
    assert meta["flow"] is not None
    assert len(meta["flow"]["steps"]) == 4
    assert len(meta["kb_matches"]) >= 1

    tokens = [payload["text"] for name, payload in events if name == "token"]
    assert len(tokens) > 5
    full_reply = "".join(tokens)
    assert "Mobile Money Scam Response" in full_reply


def test_chat_stream_handles_unclear_message_with_fallback(chat_db):
    client = TestClient(app)
    res = client.post(
        "/api/v1/triage/chat/stream",
        json={"message": "hello something weird happened today"},
    )
    assert res.status_code == 200
    events = _parse_sse(res.text)
    meta = events[0][1]
    assert meta["needs_clarification"] is True
    assert meta["flow"] is None
    assert len(meta["clarifying_questions"]) == 4

    full_reply = "".join(payload["text"] for name, payload in events if name == "token")
    assert "not sure" in full_reply.lower()


def test_chat_stream_rejects_blank_message(chat_db):
    client = TestClient(app)
    assert client.post("/api/v1/triage/chat/stream", json={"message": "  "}).status_code == 422
