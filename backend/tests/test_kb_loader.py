import math

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.models.kb import EMBEDDING_DIM, KbChunk
from app.services.embeddings import HashEmbeddingProvider
from app.services.kb_loader import build_kb_drafts, sync_kb_chunks


def test_hash_embedding_is_deterministic_and_unit_length():
    provider = HashEmbeddingProvider()
    v1 = provider.embed("Never share your one-time code or MoMo PIN")
    v2 = provider.embed("Never share your one-time code or MoMo PIN")
    assert len(v1) == EMBEDDING_DIM
    assert v1 == v2
    norm = math.sqrt(sum(x * x for x in v1))
    assert abs(norm - 1.0) < 1e-4


def test_build_kb_drafts_includes_all_languages_and_flows():
    drafts = build_kb_drafts()
    assert len(drafts) > 100
    langs = {d.language for d in drafts}
    kinds = {d.source_kind for d in drafts}
    assert langs == {"en", "rw", "fr"}
    assert {"lesson", "scam", "checklist", "guide", "flow"}.issubset(kinds)


def test_sync_kb_chunks_is_idempotent():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    drafts = build_kb_drafts()[:12]

    with Session() as db:
        first = sync_kb_chunks(db, drafts)
        db.commit()
        assert first["chunks"] == 12

        second = sync_kb_chunks(db, drafts)
        db.commit()
        assert second["chunks"] == 12
        rows = db.scalars(select(KbChunk)).all()
        assert len(rows) == 12
