from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.content_deps import get_learn_service
from app.api.deps import get_db
from app.db.models.content import AUDIENCES
from app.db.models.content_review import ContentReview
from app.db.models.lesson_progress import LessonProgress
from app.domain.content import SUPPORTED_LANGUAGES, ContentView
from app.schemas.learn import ContentDetail, ContentList, ContentSummary
from app.services.badges import compute_badges
from app.services.input_guard import sanitize_user_input
from app.services.learn_service import LearnService
from app.services.scam_drills import grade_drill_answer, list_drills

router = APIRouter(prefix="/learn", tags=["learn"])

LANGUAGE_PATTERN = "^(" + "|".join(SUPPORTED_LANGUAGES) + ")$"
AUDIENCE_PATTERN = "^(" + "|".join(AUDIENCES) + ")$"
CACHE_FIVE_MINUTES = "public, max-age=300"  # the same for everyone, so it may be cached


def _summary(view: ContentView) -> ContentSummary:
    return ContentSummary(
        slug=view.slug,
        topic=view.topic,
        audiences=list(view.audiences),
        language=view.language,
        fallback=view.is_fallback,
        title=view.title,
        summary=view.summary,
    )


class DrillAnswerRequest(BaseModel):
    selected_scam: bool
    lang: str = "en"


@router.get("/drills")
def get_scam_drills(
    lang: Annotated[str, Query(pattern=LANGUAGE_PATTERN)] = "en",
) -> dict:
    """Return interactive multilingual scam-spotting drills."""
    drills = list_drills(language=lang)
    return {"language": lang, "count": len(drills), "drills": drills}


@router.post("/drills/{drill_id}/answer")
def answer_scam_drill(drill_id: str, body: DrillAnswerRequest) -> dict:
    """Grade a scam-spotting drill answer and return explanation + key clue."""
    graded = grade_drill_answer(drill_id, selected_scam=body.selected_scam, language=body.lang)
    if graded is None:
        raise HTTPException(status_code=404, detail="Drill not found")
    return graded


@router.get("/progress")
def get_lesson_progress(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Session = Depends(get_db),
) -> dict:
    """Return completed lesson slugs and earned badges for the signed-in subscriber."""
    try:
        rows = db.scalars(
            select(LessonProgress.lesson_slug).where(LessonProgress.user_id == user.id)
        ).all()
        slugs = list(rows)
    except SQLAlchemyError:
        slugs = []
    return {
        "completed_slugs": slugs,
        "completed_count": len(slugs),
        "badges": compute_badges(slugs),
    }


class ContentReviewRequest(BaseModel):
    slug: str = Field(min_length=1, max_length=100, pattern="^[a-z0-9-]+$")
    language: str = Field(default="en", pattern=LANGUAGE_PATTERN)
    helpful: bool = True
    clarity_score: int = Field(default=5, ge=1, le=5)
    comment: str = Field(default="", max_length=500)


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def submit_content_review(
    body: ContentReviewRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Record community member feedback on a lesson or scam advisory."""
    safe_comment = (
        sanitize_user_input(body.comment.strip(), language=body.language).sanitized_text
        if body.comment.strip()
        else ""
    )
    review = ContentReview(
        content_slug=body.slug,
        language=body.language,
        helpful=body.helpful,
        clarity_score=body.clarity_score,
        comment=safe_comment,
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return {
        "id": str(review.id),
        "slug": review.content_slug,
        "helpful": review.helpful,
        "clarity_score": review.clarity_score,
        "comment": review.comment,
    }


@router.get("/reviews/{slug}")
def list_content_reviews(
    slug: Annotated[str, Path(pattern="^[a-z0-9-]{1,100}$")],
    db: Session = Depends(get_db),
) -> dict:
    """Return community clarity & helpfulness stats for one content item."""
    try:
        rows = db.scalars(
            select(ContentReview)
            .where(ContentReview.content_slug == slug)
            .order_by(ContentReview.created_at.desc())
            .limit(20)
        ).all()
    except SQLAlchemyError:
        rows = []
    total = len(rows)
    helpful_count = sum(1 for r in rows if r.helpful)
    avg_clarity = round(sum(r.clarity_score for r in rows) / total, 2) if total else 0.0
    return {
        "slug": slug,
        "total_reviews": total,
        "helpful_count": helpful_count,
        "avg_clarity": avg_clarity,
        "comments": [
            {
                "id": str(r.id),
                "language": r.language,
                "helpful": r.helpful,
                "clarity_score": r.clarity_score,
                "comment": r.comment,
            }
            for r in rows
            if r.comment
        ],
    }


@router.post("/progress/{slug}")
def complete_lesson(
    slug: Annotated[str, Path(pattern="^[a-z0-9-]{1,100}$")],
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Session = Depends(get_db),
) -> dict:
    """Record lesson completion for the signed-in subscriber and return updated badges."""
    existing = db.scalar(
        select(LessonProgress).where(
            LessonProgress.user_id == user.id,
            LessonProgress.lesson_slug == slug,
        )
    )
    if existing is None:
        db.add(LessonProgress(user_id=user.id, lesson_slug=slug))
        db.commit()
    rows = db.scalars(
        select(LessonProgress.lesson_slug).where(LessonProgress.user_id == user.id)
    ).all()
    slugs = list(rows)
    return {
        "completed_slugs": slugs,
        "completed_count": len(slugs),
        "badges": compute_badges(slugs),
    }


class ContentReviewRequest(BaseModel):
    slug: str = Field(min_length=1, max_length=100, pattern="^[a-z0-9-]+$")
    language: str = Field(default="en", pattern=LANGUAGE_PATTERN)
    helpful: bool = True
    clarity_score: int = Field(default=5, ge=1, le=5)
    comment: str = Field(default="", max_length=500)


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def submit_content_review(
    body: ContentReviewRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Record community member feedback on a lesson or scam advisory."""
    safe_comment = (
        sanitize_user_input(body.comment.strip(), language=body.language).sanitized_text
        if body.comment.strip()
        else ""
    )
    review = ContentReview(
        content_slug=body.slug,
        language=body.language,
        helpful=body.helpful,
        clarity_score=body.clarity_score,
        comment=safe_comment,
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return {
        "id": str(review.id),
        "slug": review.content_slug,
        "helpful": review.helpful,
        "clarity_score": review.clarity_score,
        "comment": review.comment,
    }


@router.get("/reviews/{slug}")
def list_content_reviews(
    slug: Annotated[str, Path(pattern="^[a-z0-9-]{1,100}$")],
    db: Session = Depends(get_db),
) -> dict:
    """Return community clarity & helpfulness stats for one content item."""
    try:
        rows = db.scalars(
            select(ContentReview)
            .where(ContentReview.content_slug == slug)
            .order_by(ContentReview.created_at.desc())
            .limit(20)
        ).all()
    except SQLAlchemyError:
        rows = []
    total = len(rows)
    helpful_count = sum(1 for r in rows if r.helpful)
    avg_clarity = round(sum(r.clarity_score for r in rows) / total, 2) if total else 0.0
    return {
        "slug": slug,
        "total_reviews": total,
        "helpful_count": helpful_count,
        "avg_clarity": avg_clarity,
        "comments": [
            {
                "id": str(r.id),
                "language": r.language,
                "helpful": r.helpful,
                "clarity_score": r.clarity_score,
                "comment": r.comment,
            }
            for r in rows
            if r.comment
        ],
    }


@router.get("/{kind}")
def list_content(
    kind: Annotated[str, Path(max_length=20)],
    response: Response,
    service: Annotated[LearnService, Depends(get_learn_service)],
    lang: Annotated[str, Query(pattern=LANGUAGE_PATTERN)] = "en",
    audience: Annotated[str | None, Query(pattern=AUDIENCE_PATTERN)] = None,
    topic: Annotated[str | None, Query(max_length=50, pattern="^[a-z0-9-]+$")] = None,
) -> ContentList:
    views = service.list(kind, language=lang, audience=audience, topic=topic)
    response.headers["Cache-Control"] = CACHE_FIVE_MINUTES
    return ContentList(items=[_summary(v) for v in views], count=len(views))


@router.get("/{kind}/{slug}")
def read_content(
    kind: Annotated[str, Path(max_length=20)],
    slug: Annotated[str, Path(pattern="^[a-z0-9-]{1,100}$")],
    response: Response,
    service: Annotated[LearnService, Depends(get_learn_service)],
    lang: Annotated[str, Query(pattern=LANGUAGE_PATTERN)] = "en",
) -> ContentDetail:
    view = service.get(kind, slug, language=lang)
    response.headers["Cache-Control"] = CACHE_FIVE_MINUTES
    return ContentDetail(
        **_summary(view).model_dump(), body=view.body, published_at=view.published_at
    )
