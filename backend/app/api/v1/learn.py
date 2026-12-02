from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response

from app.api.content_deps import get_learn_service
from app.db.models.content import AUDIENCES
from app.domain.content import SUPPORTED_LANGUAGES, ContentView
from app.schemas.learn import ContentDetail, ContentList, ContentSummary
from app.services.learn_service import LearnService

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
