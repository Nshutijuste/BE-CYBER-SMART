from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.domain.content import ContentRepository
from app.repositories.content_repository import SqlContentRepository
from app.services.learn_service import LearnService


def get_content_repository(db: Annotated[Session, Depends(get_db)]) -> ContentRepository:
    return SqlContentRepository(db)


def get_learn_service(
    content: Annotated[ContentRepository, Depends(get_content_repository)],
) -> LearnService:
    return LearnService(content)
