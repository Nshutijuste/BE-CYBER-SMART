"""Chunk and load bilingual content + guided flows into pgvector (kb_chunks)."""

from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models.kb import KbChunk
from app.services.content_loader import load_content
from app.services.embeddings import EmbeddingProvider, HashEmbeddingProvider
from app.services.guided_flows import list_guided_flows

DEFAULT_CONTENT_ROOT = Path(__file__).resolve().parents[3] / "content"


@dataclass(frozen=True)
class KbChunkDraft:
    source_kind: str
    source_slug: str
    language: str
    chunk_index: int
    title: str
    content: str


def split_markdown_chunks(title: str, summary: str, body: str) -> list[str]:
    """Split a Markdown document by '## ' sections, keeping each chunk self-contained."""
    sections: list[str] = []
    current_lines: list[str] = []

    for line in body.replace("\r\n", "\n").splitlines():
        if line.startswith("## ") and current_lines:
            sections.append("\n".join(current_lines).strip())
            current_lines = [line]
        else:
            current_lines.append(line)
    if current_lines:
        sections.append("\n".join(current_lines).strip())

    chunks: list[str] = []
    for sec in sections:
        if sec:
            chunks.append(f"{title}\n{summary}\n\n{sec}".strip())
    if not chunks:
        chunks.append(f"{title}\n{summary}".strip())
    return chunks


def build_kb_drafts(content_root: Path = DEFAULT_CONTENT_ROOT) -> list[KbChunkDraft]:
    drafts: list[KbChunkDraft] = []
    loaded = load_content(content_root)
    if loaded.problems:
        raise ValueError("Content files have problems: " + "; ".join(loaded.problems))

    for source in loaded.sources:
        for text in source.texts.values():
            parts = split_markdown_chunks(text.title, text.summary, text.body)
            for idx, chunk_text in enumerate(parts):
                drafts.append(
                    KbChunkDraft(
                        source_kind=source.kind,
                        source_slug=source.slug,
                        language=text.language,
                        chunk_index=idx,
                        title=text.title,
                        content=chunk_text,
                    )
                )

    for lang in ("en", "rw", "fr"):
        for flow in list_guided_flows(language=lang):
            step_lines = [
                f"{i + 1}. {s.title}: {s.instruction} ({s.warning})"
                for i, s in enumerate(flow.steps)
            ]
            body = f"{flow.title}\n{flow.summary}\n\n" + "\n".join(step_lines)
            drafts.append(
                KbChunkDraft(
                    source_kind="flow",
                    source_slug=flow.category,
                    language=lang,
                    chunk_index=0,
                    title=flow.title,
                    content=body,
                )
            )

    return drafts


def sync_kb_chunks(
    db: Session,
    drafts: list[KbChunkDraft],
    embedder: EmbeddingProvider | None = None,
) -> dict[str, int]:
    provider = embedder or HashEmbeddingProvider()
    existing_count = db.scalar(select(KbChunk.id).limit(1))
    if existing_count is not None:
        db.execute(delete(KbChunk))

    for draft in drafts:
        db.add(
            KbChunk(
                source_kind=draft.source_kind,
                source_slug=draft.source_slug,
                language=draft.language,
                chunk_index=draft.chunk_index,
                title=draft.title,
                content=draft.content,
                embedding=provider.embed(draft.content),
            )
        )
    db.flush()
    return {
        "chunks": len(drafts),
        "en": sum(1 for d in drafts if d.language == "en"),
        "rw": sum(1 for d in drafts if d.language == "rw"),
        "fr": sum(1 for d in drafts if d.language == "fr"),
    }
