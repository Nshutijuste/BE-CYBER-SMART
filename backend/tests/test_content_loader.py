import pytest

from app.services.content_loader import load_content


def good(title="A title", summary="A summary", status="published", body="Some helpful text here.\n"):
    return f'---\ntitle: "{title}"\nsummary: "{summary}"\nstatus: {status}\n---\n{body}'


def make(root, *, kind="lessons", slug="never-share-code", meta=None, texts=None):
    folder = root / kind / slug
    folder.mkdir(parents=True)
    if meta is not False:
        text = meta if meta is not None else "topic: accounts\naudiences: [general, elderly]\n"
        (folder / "item.yml").write_text(text, encoding="utf-8")
    for name, content in (texts if texts is not None else {"en.md": good()}).items():
        (folder / name).write_bytes(content.encode("utf-8") if isinstance(content, str) else content)
    return folder


def problems(root) -> list[str]:
    return load_content(root).problems


def test_a_good_item_is_loaded(tmp_path):
    make(tmp_path, texts={"en.md": good("English"), "fr.md": good("Français", status="in_review")})
    result = load_content(tmp_path)
    assert result.problems == []
    source = result.sources[0]
    assert (source.kind, source.slug, source.topic) == ("lesson", "never-share-code", "accounts")
    assert source.audiences == ("elderly", "general")
    assert set(source.texts) == {"en", "fr"}
    assert source.texts["en"].title == "English"
    assert source.texts["en"].body == "Some helpful text here.\n"
    assert source.texts["fr"].status == "in_review"


def test_windows_line_endings_and_a_byte_order_mark_load_the_same(tmp_path):
    windows = "\ufeff" + good().replace("\n", "\r\n")
    make(tmp_path, texts={"en.md": windows.encode("utf-8")})
    assert load_content(tmp_path).sources[0].texts["en"].body == "Some helpful text here.\n"


def test_items_come_back_in_a_steady_order_and_ignored_files_are_ignored(tmp_path):
    make(tmp_path, slug="b-second")
    make(tmp_path, slug="a-first")
    make(tmp_path, kind="scams", slug="c-scam")
    (tmp_path / "README.md").write_text("notes", encoding="utf-8")
    (tmp_path / ".hidden").mkdir()
    result = load_content(tmp_path)
    assert result.problems == []
    assert [s.slug for s in result.sources] == ["a-first", "b-second", "c-scam"]
    assert result.sources[2].kind == "scam"


def test_a_missing_folder_is_reported(tmp_path):
    assert "not found" in problems(tmp_path / "nope")[0]


def test_an_unknown_kind_folder_is_reported(tmp_path):
    make(tmp_path, kind="memes")
    assert any("unknown folder" in p for p in problems(tmp_path))


@pytest.mark.parametrize("slug", ["Has-Capitals", "has_underscore", "-leading", "trailing-", "two--dashes"])
def test_a_bad_slug_is_reported(tmp_path, slug):
    make(tmp_path, slug=slug)
    assert any("folder name" in p for p in problems(tmp_path))


def test_item_yml_problems_are_reported(tmp_path):
    make(tmp_path, slug="no-meta", meta=False)
    make(tmp_path, slug="no-topic", meta="audiences: [general]\n")
    make(tmp_path, slug="bad-topic", meta="topic: Bad Topic\naudiences: [general]\n")
    make(tmp_path, slug="no-audience", meta="topic: accounts\n")
    make(tmp_path, slug="empty-audience", meta="topic: accounts\naudiences: []\n")
    make(tmp_path, slug="odd-audience", meta="topic: accounts\naudiences: [everybody]\n")
    make(tmp_path, slug="extra-line", meta="topic: accounts\naudiences: [general]\nowner: me\n")
    make(tmp_path, slug="broken-yaml", meta="topic: [unclosed\n")
    found = " | ".join(problems(tmp_path))
    for expected in ("item.yml is missing", "topic must be", "audiences must be a list",
                     "unknown audience 'everybody'", "unknown line 'owner'", "item.yml is not valid"):
        assert expected in found
    assert load_content(tmp_path).sources == []


def test_unexpected_files_and_unknown_languages_are_reported(tmp_path):
    make(tmp_path, texts={"en.md": good(), "de.md": good(), "notes.txt": "x", "fr.markdown": good()})
    found = problems(tmp_path)
    assert sum("unexpected file" in p for p in found) == 3


def test_an_english_text_is_required(tmp_path):
    make(tmp_path, texts={"fr.md": good()})
    assert any("English text" in p for p in problems(tmp_path))


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        ("no header at all\n", "must start with a header"),
        ("---\ntitle: x\nsummary: y\nstatus: draft\n", "not closed"),
        ("---\n---\ntext\n", "must list title"),
        ('---\ntitle: "T"\nsummary: "S"\nstatus: draft\nstatuss: oops\n---\ntext\n', "unknown header line 'statuss'"),
        ('---\nsummary: "S"\nstatus: draft\n---\ntext\n', "needs a title"),
        ('---\ntitle: "T"\nstatus: draft\n---\ntext\n', "needs a summary"),
        (good(title="x" * 201), "title is longer"),
        (good(summary="x" * 501), "summary is longer"),
        (good(status="approved"), "status must be one of"),
        (good(body="\n\n"), "text is empty"),
        (good(body="Click <script>alert(1)</script>"), "raw HTML"),
        (good(body="A <b>bold</b> idea"), "raw HTML"),
        (good(body="[open](javascript:alert(1))"), "links may not start"),
        (good(body="[open]( DATA:text/html;base64,AAAA)"), "links may not start"),
        ('---\ntitle: Has: a colon\nsummary: "S"\nstatus: draft\n---\ntext\n', "not valid"),
    ],
)
def test_text_problems_are_reported(tmp_path, content, expected):
    make(tmp_path, texts={"en.md": content})
    found = problems(tmp_path)
    assert any(expected in p for p in found), found
    assert load_content(tmp_path).sources == []


def test_plain_less_than_signs_and_normal_links_are_allowed(tmp_path):
    make(tmp_path, texts={"en.md": good(body="If a < b then see [our guide](https://example.com/guide).\n")})
    assert problems(tmp_path) == []


def test_every_problem_is_reported_not_just_the_first(tmp_path):
    make(tmp_path, slug="first-bad", texts={"en.md": good(status="nope")})
    make(tmp_path, slug="second-bad", texts={"en.md": good(body="<b>x</b>")})
    assert len(problems(tmp_path)) == 2
