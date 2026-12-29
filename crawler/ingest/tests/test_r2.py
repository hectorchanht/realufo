import subprocess

import pytest

import ingest.r2 as r2
from ingest.models import Candidate, R2_BASE

def _c(origin):
    c = Candidate(id="X", archive="aaro", agency="AARO", agency_full="AARO", title="t",
                  summary="", incident_date="", location="", doc_date="", kind="image",
                  redacted=0, virin="", r2_key="images/aaro/x.jpg",
                  cdn_url=f"{R2_BASE}/images/aaro/x.jpg", mime="image/jpeg", thumb_url="")
    c._origin = origin
    return c

def test_mirror_skips_when_already_in_r2(monkeypatch):
    monkeypatch.setattr(r2.fetch, "head_ok", lambda u: True)
    calls = []
    monkeypatch.setattr(r2, "put", lambda *a, **k: calls.append(a))
    assert r2.mirror(_c("https://origin/x.jpg"), "/tmp") is True
    assert calls == []                       # no upload needed

def test_mirror_downloads_and_uploads_when_missing(monkeypatch):
    seen = {"head": 0}
    def head(u):
        seen["head"] += 1
        return seen["head"] > 1              # 404 first (pre), 200 after upload
    monkeypatch.setattr(r2.fetch, "head_ok", head)
    monkeypatch.setattr(r2.fetch, "download", lambda u, d: 10)
    puts = []
    monkeypatch.setattr(r2, "put", lambda k, p, ct: puts.append(k))
    assert r2.mirror(_c("https://origin/x.jpg"), "/tmp") is True
    assert puts == ["images/aaro/x.jpg"]


def _wrangler(monkeypatch, results):
    """Fake wrangler: each call pops (returncode, stderr). Returns (commands run, seconds slept)."""
    cmds, slept, left = [], [], list(results)

    def run(cmd, **kw):
        cmds.append(cmd)
        code, err = left.pop(0)
        return subprocess.CompletedProcess(cmd, code, "", err)
    monkeypatch.setattr(r2.subprocess, "run", run)
    monkeypatch.setattr(r2.time, "sleep", slept.append)
    return cmds, slept


def test_put_retries_a_transient_cloudflare_error(monkeypatch):
    cmds, slept = _wrangler(monkeypatch, [(1, "code: 10001 please try again"), (1, "502 Bad Gateway"), (0, "")])
    r2.put("k.jpg", "/tmp/k.jpg", "image/jpeg")
    assert len(cmds) == 3 and slept == [5, 10]
    assert "realufo/k.jpg" in cmds[0] and "--remote" in cmds[0]


def test_put_gives_up_after_the_last_retry(monkeypatch):
    cmds, _ = _wrangler(monkeypatch, [(1, "503")] * 3)
    with pytest.raises(subprocess.CalledProcessError):
        r2.put("k.jpg", "/tmp/k.jpg", "image/jpeg")
    assert len(cmds) == 3


def test_put_does_not_retry_a_permanent_error(monkeypatch):
    cmds, slept = _wrangler(monkeypatch, [(1, "Authentication error")])
    with pytest.raises(subprocess.CalledProcessError) as e:
        r2.put("k.jpg", "/tmp/k.jpg", "image/jpeg")
    assert len(cmds) == 1 and slept == []
    assert e.value.stderr == "Authentication error"


def test_mirror_failure_returns_false_and_removes_the_temp_file(monkeypatch, tmp_path):
    monkeypatch.setattr(r2.fetch, "head_ok", lambda u: False)
    monkeypatch.setattr(r2.fetch, "download", lambda u, d: open(d, "w").close())

    def put(*a):
        raise subprocess.CalledProcessError(1, "wrangler")
    monkeypatch.setattr(r2, "put", put)
    assert r2.mirror(_c("https://origin/x.jpg"), str(tmp_path)) is False
    assert list(tmp_path.iterdir()) == []


def test_mirror_is_false_when_the_upload_is_not_readable_afterwards(monkeypatch, tmp_path):
    monkeypatch.setattr(r2.fetch, "head_ok", lambda u: False)
    monkeypatch.setattr(r2.fetch, "download", lambda u, d: 10)
    monkeypatch.setattr(r2, "put", lambda *a: None)
    assert r2.mirror(_c("https://origin/x.jpg"), str(tmp_path)) is False
