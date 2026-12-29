import urllib.request

import pytest
from ingest import pdf_clips

ROW = {"id": "DOW-UAP-D097", "archive": "wargov"}


def test_key_matches_the_shape_the_worker_looks_up():
    assert pdf_clips.key(ROW) == "clips/wargov/DOW-UAP-D097.mp4"


def test_clean_title():
    assert pdf_clips.clean_title("A-1", "A-1, Some_file  name") == "Some file name"
    assert pdf_clips.clean_title("A-1", None) == "A-1"
    long = pdf_clips.clean_title("A-1", "word " * 40)
    assert len(long) <= 48 and long.endswith("…")


def test_text_is_escaped_for_the_ffmpeg_filter():
    assert pdf_clips.esc("it's 10:30") == "its 10\\:30"


@pytest.mark.xfail(strict=True, reason="BUG: R2_BASE + key has no '/', so every HEAD hits a bad host and no clip is ever skipped")
def test_has_clip_checks_the_clip_url(monkeypatch):
    seen = []

    class Ok:
        status = 200

    monkeypatch.setattr(urllib.request, "urlopen", lambda req, timeout: seen.append(req.full_url) or Ok())
    pdf_clips.has_clip(ROW)
    assert seen == ["https://assets.realufo.org/clips/wargov/DOW-UAP-D097.mp4"]
