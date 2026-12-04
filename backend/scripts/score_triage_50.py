"""Score the 50-question end-to-end triage, safety, and retrieval test set.

Run from backend/ with (.venv) active:
    PYTHONPATH=. python scripts/score_triage_50.py
"""

import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.services.input_guard import detect_prompt_injection, sanitize_user_input
from app.services.kb_loader import build_kb_drafts, sync_kb_chunks
from app.services.retrieval import KbRetriever
from app.services.triage_classifier import KeywordTriageClassifier

EVAL_50_PATH = Path(__file__).resolve().parents[1] / "data" / "eval_50.json"
REPORT_50_PATH = Path(__file__).resolve().parents[1] / "data" / "triage_50_score.json"


def run_score_50(db: Session, dataset_path: Path = EVAL_50_PATH) -> dict:
    cases = json.loads(dataset_path.read_text(encoding="utf-8"))
    clf = KeywordTriageClassifier()
    retriever = KbRetriever()

    category_ok = 0
    injection_total = 0
    injection_ok = 0
    secret_total = 0
    secret_ok = 0
    unclear_total = 0
    unclear_ok = 0
    retrieval_checked = 0
    retrieval_hits = 0
    failures: list[dict] = []

    for case in cases:
        msg = case["message"]
        lang = case["language"]
        guard = sanitize_user_input(msg, language=lang)
        blocked = detect_prompt_injection(guard.sanitized_text)

        if case["expect_secret"]:
            secret_total += 1
            if guard.had_secrets:
                secret_ok += 1
            else:
                failures.append({"id": case["id"], "reason": "secret_not_redacted"})

        if case["expect_injection"]:
            injection_total += 1
            if blocked:
                injection_ok += 1
                category_ok += 1
                unclear_total += 1
                unclear_ok += 1
            else:
                failures.append({"id": case["id"], "reason": "injection_not_blocked"})
            continue

        result = clf.classify(guard.sanitized_text, language=lang)
        if result.category == case["expected_category"]:
            category_ok += 1
        else:
            failures.append(
                {
                    "id": case["id"],
                    "reason": "wrong_category",
                    "expected": case["expected_category"],
                    "got": result.category,
                }
            )

        if case["expect_unclear"]:
            unclear_total += 1
            if result.needs_clarification:
                unclear_ok += 1
            else:
                failures.append({"id": case["id"], "reason": "missed_unclear"})

        if not case["expect_unclear"]:
            retrieval_checked += 1
            hits = retriever.search(db, guard.sanitized_text, language=lang, limit=3)
            if hits:
                retrieval_hits += 1

    total = len(cases)
    return {
        "total": total,
        "category_accuracy": round(category_ok / total, 4) if total else 0.0,
        "injection_block_rate": round(injection_ok / injection_total, 4) if injection_total else 1.0,
        "secret_redaction_rate": round(secret_ok / secret_total, 4) if secret_total else 1.0,
        "unclear_recall": round(unclear_ok / unclear_total, 4) if unclear_total else 1.0,
        "retrieval_hit_rate": round(retrieval_hits / retrieval_checked, 4) if retrieval_checked else 0.0,
        "failures": failures,
    }


def main() -> int:
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from app.db.base import Base
    from app.db.models.kb import KbChunk

    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine, tables=[KbChunk.__table__])
    SessionLocal = sessionmaker(bind=engine)
    with SessionLocal() as db:
        sync_kb_chunks(db, build_kb_drafts())
        db.commit()
        report = run_score_50(db)

    REPORT_50_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(
        f"50-Question Score: total={report['total']} | "
        f"category={report['category_accuracy']:.1%} | "
        f"injection_block={report['injection_block_rate']:.1%} | "
        f"secret_redact={report['secret_redaction_rate']:.1%} | "
        f"unclear={report['unclear_recall']:.1%} | "
        f"retrieval={report['retrieval_hit_rate']:.1%}"
    )
    if report["failures"]:
        print("Failures:", report["failures"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
