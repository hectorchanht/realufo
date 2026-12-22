import types

import pytest
from ingest import motion

np = pytest.importorskip("numpy")
W, H = motion.WIDTH, 90
GRADIENT = np.repeat(np.arange(H, dtype=np.uint8)[:, None], W, axis=1)


def decode(monkeypatch, frames):
    raw = np.stack(frames).tobytes() if frames else b""
    monkeypatch.setattr(motion.subprocess, "run", lambda *a, **k: types.SimpleNamespace(stdout=raw))
    return motion.score_frames("x.mp4")


def test_static_card_scores_zero_and_motion_scores_its_mean_difference(monkeypatch):
    assert decode(monkeypatch, [GRADIENT] * 16) == (0.0, 16)
    assert decode(monkeypatch, [GRADIENT + 10 * (i % 2) for i in range(16)]) == (10.0, 16)


def test_nothing_decoded_raises(monkeypatch):
    with pytest.raises(RuntimeError):
        decode(monkeypatch, [])


@pytest.mark.xfail(strict=True, reason="BUG: a clip under 2 s is still cut into 16 'frames', so half-frames are compared")
def test_static_clip_shorter_than_the_window_scores_zero(monkeypatch):
    assert decode(monkeypatch, [GRADIENT] * 8) == (0.0, 8)
