"""Check the content files and copy them into the database.

Run from backend/ with (.venv) active:
    Linux / Git Bash:  PYTHONPATH=. python scripts/import_content.py --check
    PowerShell:        $env:PYTHONPATH="."; python scripts/import_content.py --check

    --check                     only check the files (no database needed)
    --dry-run --reviewer EMAIL  show what would change, write nothing
    --reviewer EMAIL            write to the database; EMAIL is the person who reviewed
                                the texts marked "published"
"""

import sys
from datetime import UTC, datetime
from pathlib import Path

from app.services.content_loader import load_content

ROOT = Path(__file__).resolve().parents[2] / "content"


def option(argv: list[str], name: str) -> str | None:
    if name in argv and argv.index(name) + 1 < len(argv):
        return argv[argv.index(name) + 1]
    return None


def main(argv: list[str]) -> int:
    loaded = load_content(ROOT)
    if loaded.problems:
        print("The content files have problems:")
        for problem in loaded.problems:
            print(f"  - {problem}")
        return 1
    texts = sum(len(source.texts) for source in loaded.sources)
    print(f"The content files are fine: {len(loaded.sources)} items, {texts} texts.")
    if "--check" in argv:
        return 0

    # These need the database settings, so they are loaded only after the check.
    from sqlalchemy import select

    from app.db.models import User
    from app.db.session import SessionLocal
    from app.services.content_importer import ReviewerRequiredError, sync_content

    reviewer_email = option(argv, "--reviewer")
    with SessionLocal() as db:
        reviewer_id = None
        if reviewer_email:
            reviewer_id = db.scalar(select(User.id).where(User.email == reviewer_email.lower()))
            if reviewer_id is None:
                print(f"No account with the email {reviewer_email}.")
                return 1
        try:
            report = sync_content(db, loaded.sources, reviewer_id=reviewer_id, now=datetime.now(UTC))
        except ReviewerRequiredError as error:
            db.rollback()
            print(error)
            return 1
        if "--dry-run" in argv:
            db.rollback()
            print("Dry run: nothing was written.")
        else:
            db.commit()
    print(
        f"Items created: {report.items_created}. Texts created: {report.texts_created}, "
        f"updated: {report.texts_updated}, unchanged: {report.texts_unchanged}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
