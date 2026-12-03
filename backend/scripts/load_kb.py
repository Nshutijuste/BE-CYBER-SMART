"""Load the bilingual (EN/RW/FR) knowledge base into pgvector (kb_chunks).

Run from backend/ with (.venv) active:
    PYTHONPATH=. python scripts/load_kb.py --check
    PYTHONPATH=. python scripts/load_kb.py --dry-run
    PYTHONPATH=. python scripts/load_kb.py
"""

import sys

from app.services.kb_loader import build_kb_drafts, sync_kb_chunks


def main(argv: list[str]) -> int:
    drafts = build_kb_drafts()
    en = sum(1 for d in drafts if d.language == "en")
    rw = sum(1 for d in drafts if d.language == "rw")
    fr = sum(1 for d in drafts if d.language == "fr")
    print(f"KB drafts ready: {len(drafts)} chunks (EN={en}, RW={rw}, FR={fr}).")
    if "--check" in argv:
        return 0

    from app.db.session import SessionLocal

    with SessionLocal() as db:
        report = sync_kb_chunks(db, drafts)
        if "--dry-run" in argv:
            db.rollback()
            print("Dry run: nothing written.", report)
        else:
            db.commit()
            print("Loaded into pgvector:", report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
