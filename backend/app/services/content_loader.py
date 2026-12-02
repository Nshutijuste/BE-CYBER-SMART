"""Reads content from Markdown files in the repository and checks every rule.

Layout:   content/<lessons|scams|checklists|guides>/<slug>/item.yml
                                                            /en.md  /fr.md  /rw.md
"""

import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from app.db.models.content import AUDIENCES, STATUSES
from app.domain.content import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES

KIND_BY_FOLDER = {
    "lessons": "lesson",
    "scams": "scam",
    "checklists": "checklist",
    "guides": "guide",
}
NAME = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")  # slugs and topics
RAW_HTML = re.compile(r"<(?:/?[a-zA-Z][a-zA-Z0-9]*[\s/>]|!)")
BAD_LINK = re.compile(r"\]\(\s*(?:javascript|data|vbscript):", re.IGNORECASE)
TEXT_KEYS = {"title", "summary", "status"}
MAX_TITLE, MAX_SUMMARY, MAX_SLUG, MAX_TOPIC = 200, 500, 100, 50


@dataclass(frozen=True)
class TextSource:
    language: str
    title: str
    summary: str
    body: str
    status: str
    path: str


@dataclass(frozen=True)
class ContentSource:
    kind: str
    slug: str
    topic: str
    audiences: tuple[str, ...]
    texts: dict[str, TextSource]


@dataclass
class LoadResult:
    sources: list[ContentSource] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)


def _read(path: Path) -> str:
    # utf-8-sig drops a Windows byte-order mark; CRLF becomes LF, so Windows and Linux agree.
    return path.read_text(encoding="utf-8-sig").replace("\r\n", "\n")


def _parse_text(path: Path, shown: str, language: str, problems: list[str]) -> TextSource | None:
    raw = _read(path)
    if not raw.startswith("---\n"):
        problems.append(f"{shown}: the file must start with a header block between --- lines")
        return None
    end = raw.find("\n---\n", 3)
    if end == -1:
        problems.append(f"{shown}: the header block is not closed with a --- line")
        return None
    try:
        header = yaml.safe_load(raw[4:end])
    except yaml.YAMLError:
        problems.append(f"{shown}: the header is not valid (put quotes around text that has a colon)")
        return None
    if not isinstance(header, dict):
        problems.append(f"{shown}: the header must list title, summary and status")
        return None

    before = len(problems)
    for key in sorted(set(header) - TEXT_KEYS):
        problems.append(f"{shown}: unknown header line '{key}'")
    title, summary, status = header.get("title"), header.get("summary"), header.get("status")
    body = raw[end + 5 :].strip()
    if not isinstance(title, str) or not title.strip():
        problems.append(f"{shown}: the header needs a title")
    elif len(title) > MAX_TITLE:
        problems.append(f"{shown}: the title is longer than {MAX_TITLE} characters")
    if not isinstance(summary, str) or not summary.strip():
        problems.append(f"{shown}: the header needs a summary")
    elif len(summary) > MAX_SUMMARY:
        problems.append(f"{shown}: the summary is longer than {MAX_SUMMARY} characters")
    if status not in STATUSES:
        problems.append(f"{shown}: status must be one of {', '.join(STATUSES)}")
    if not body:
        problems.append(f"{shown}: the text is empty")
    if RAW_HTML.search(body):
        problems.append(f"{shown}: raw HTML is not allowed, use Markdown only")
    if BAD_LINK.search(body):
        problems.append(f"{shown}: links may not start with javascript:, data: or vbscript:")
    if len(problems) > before:
        return None
    return TextSource(language, title.strip(), summary.strip(), body + "\n", status, shown)


def _parse_item(folder: Path, kind: str, shown: str, problems: list[str]) -> ContentSource | None:
    slug = folder.name
    before = len(problems)
    if not NAME.match(slug) or len(slug) > MAX_SLUG:
        problems.append(f"{shown}: the folder name must be lowercase words joined by dashes")

    topic, audiences = None, None
    meta_path = folder / "item.yml"
    if not meta_path.is_file():
        problems.append(f"{shown}/item.yml is missing")
    else:
        try:
            meta = yaml.safe_load(_read(meta_path)) or {}
        except yaml.YAMLError:
            meta = None
            problems.append(f"{shown}/item.yml is not valid")
        if isinstance(meta, dict):
            topic, audiences = meta.get("topic"), meta.get("audiences")
            for key in sorted(set(meta) - {"topic", "audiences"}):
                problems.append(f"{shown}/item.yml: unknown line '{key}'")
            if not isinstance(topic, str) or not NAME.match(topic) or len(topic) > MAX_TOPIC:
                problems.append(f"{shown}/item.yml: topic must be lowercase words joined by dashes")
            if not isinstance(audiences, list) or not audiences:
                problems.append(f"{shown}/item.yml: audiences must be a list, for example [general]")
            else:
                for audience in audiences:
                    if audience not in AUDIENCES:
                        problems.append(
                            f"{shown}/item.yml: unknown audience '{audience}' "
                            f"(use {', '.join(AUDIENCES)})"
                        )
        elif meta is not None:
            problems.append(f"{shown}/item.yml must list topic and audiences")

    texts: dict[str, TextSource] = {}
    for path in sorted(folder.iterdir()):
        if path.name == "item.yml" or path.name.startswith("."):
            continue
        language = path.stem
        if path.suffix != ".md" or language not in SUPPORTED_LANGUAGES:
            problems.append(
                f"{shown}/{path.name}: unexpected file (use {', '.join(SUPPORTED_LANGUAGES)} "
                f"with the ending .md)"
            )
            continue
        text = _parse_text(path, f"{shown}/{path.name}", language, problems)
        if text is not None:
            texts[language] = text
    if not (folder / f"{DEFAULT_LANGUAGE}.md").is_file():
        problems.append(f"{shown}: needs an English text (en.md), it is the fallback")

    if len(problems) > before or not isinstance(audiences, list):
        return None
    return ContentSource(kind, slug, topic, tuple(sorted(set(audiences))), texts)


def load_content(root: Path) -> LoadResult:
    result = LoadResult()
    if not root.is_dir():
        result.problems.append(f"The content folder was not found: {root}")
        return result
    for kind_folder in sorted(root.iterdir()):
        if kind_folder.name.startswith(".") or not kind_folder.is_dir():
            continue  # README files and hidden files are ignored
        kind = KIND_BY_FOLDER.get(kind_folder.name)
        if kind is None:
            result.problems.append(
                f"content/{kind_folder.name}: unknown folder (use {', '.join(KIND_BY_FOLDER)})"
            )
            continue
        for item_folder in sorted(kind_folder.iterdir()):
            if item_folder.name.startswith(".") or not item_folder.is_dir():
                continue
            shown = f"content/{kind_folder.name}/{item_folder.name}"
            source = _parse_item(item_folder, kind, shown, result.problems)
            if source is not None:
                result.sources.append(source)
    return result
