from pathlib import Path

import pytest

from app.services.content_loader import load_content

ROOT = Path(__file__).resolve().parents[2] / "content"


@pytest.mark.skipif(not ROOT.exists(), reason="there is no content folder yet")
def test_every_content_file_in_the_repository_follows_the_rules():
    result = load_content(ROOT)
    assert result.problems == [], "\n".join(result.problems)
    assert result.sources, "the content folder is empty"
