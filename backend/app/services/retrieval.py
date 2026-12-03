"""Semantic retrieval service over pgvector kb_chunks (with SQLite test fallback)."""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.kb import KbChunk
from app.domain.triage import DEFAULT_RETRIEVAL_MIN_SCORE
from app.services.embeddings import EmbeddingProvider, HashEmbeddingProvider

_FOLDER_BY_KIND = {
    "lesson": "lessons",
    "scam": "scams",
    "checklist": "checklists",
    "guide": "guides",
}


@dataclass(frozen=True)
class RetrievedChunk:
    source_kind: str
    source_slug: str
    language: str
    title: str
    snippet: str
    score: float
    href: str


def _build_href(source_kind: str, source_slug: str) -> str:
    folder = _FOLDER_BY_KIND.get(source_kind)
    if folder:
        return f"/learn/{folder}/{source_slug}"
    return "/triage"


def _make_snippet(content: str, max_len: int = 220) -> str:
    lines = [line.strip() for line in content.splitlines() if line.strip()]
    body = " ".join(lines[2:] if len(lines) > 2 else lines)
    if len(body) <= max_len:
        return body
    return body[: max_len - 1].rstrip() + "…"


class KbRetriever:
    """Retrieves top matching bilingual KB chunks using cosine similarity."""

    def __init__(self, embedder: EmbeddingProvider | None = None) -> None:
        self.embedder = embedder or HashEmbeddingProvider()

    def search(
        self,
        db: Session,
        query: str,
        *,
        language: str = "en",
        limit: int = 5,
        min_score: float = DEFAULT_RETRIEVAL_MIN_SCORE,
    ) -> list[RetrievedChunk]:
        lang = language if language in ("en", "rw", "fr") else "en"
        query_vec = self.embedder.embed(query)
        dialect = db.bind.dialect.name if db.bind is not None else "sqlite"

        raw_limit = max(limit * 6, 20)
        if dialect == "postgresql":
            distance = KbChunk.embedding.cosine_distance(query_vec)
            stmt = (
                select(KbChunk, (1.0 - distance).label("score"))
                .where(KbChunk.language == lang)
                .order_by(distance)
                .limit(raw_limit)
            )
            rows = db.execute(stmt).all()
            scored = [(chunk, float(score)) for chunk, score in rows]
        else:
            chunks = db.scalars(select(KbChunk).where(KbChunk.language == lang)).all()
            scored = [
                (
                    chunk,
                    sum(a * b for a, b in zip(query_vec, chunk.embedding, strict=False)),
                )
                for chunk in chunks
            ]
            scored.sort(key=lambda item: item[1], reverse=True)
            scored = scored[:raw_limit]

        # Deduplicate by (source_kind, source_slug) keeping highest-scoring chunk
        results: list[RetrievedChunk] = []
        seen: set[tuple[str, str]] = set()
        for chunk, score in scored:
            if score < min_score:
                continue
            key = (chunk.source_kind, chunk.source_slug)
            if key in seen:
                continue
            seen.add(key)
            results.append(
                RetrievedChunk(
                    source_kind=chunk.source_kind,
                    source_slug=chunk.source_slug,
                    language=chunk.language,
                    title=chunk.title,
                    snippet=_make_snippet(chunk.content),
                    score=round(score, 4),
                    href=_build_href(chunk.source_kind, chunk.source_slug),
                )
            )
            if len(results) >= limit:
                break

        return results
