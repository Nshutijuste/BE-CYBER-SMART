from app.core.errors import NotFoundError
from app.domain.content import ContentRepository, ContentView

# The address uses plural words, the database uses singular ones.
KIND_BY_PATH = {
    "lessons": "lesson",
    "scams": "scam",
    "checklists": "checklist",
    "guides": "guide",
}


def _kind(path_kind: str) -> str:
    try:
        return KIND_BY_PATH[path_kind]
    except KeyError:
        raise NotFoundError() from None


class LearnService:
    def __init__(self, content: ContentRepository) -> None:
        self._content = content

    def list(
        self, path_kind: str, *, language: str, audience: str | None, topic: str | None
    ) -> list[ContentView]:
        return self._content.list_published(
            kind=_kind(path_kind), language=language, audience=audience, topic=topic
        )

    def get(self, path_kind: str, slug: str, *, language: str) -> ContentView:
        view = self._content.get_published(kind=_kind(path_kind), slug=slug, language=language)
        if view is None:
            raise NotFoundError()
        return view
