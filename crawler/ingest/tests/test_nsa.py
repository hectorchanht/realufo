import hashlib

from ingest.sources import nsa


def test_no_live_mirror_yields_nothing(monkeypatch):
    monkeypatch.setattr(nsa, "_probe", lambda url: False)
    assert nsa.candidates(set()) == []


def test_first_live_mirror_wins_and_the_record_is_complete(monkeypatch):
    monkeypatch.setattr(nsa, "_probe", lambda url: url == nsa.MIRRORS[1])
    taken = set()
    [c] = nsa.candidates(taken)
    assert c._origin == nsa.MIRRORS[1] and c._source == nsa.SOURCE_PAGE
    assert (c.archive, c.kind, c.mime) == ("nsa", "pdf", "application/pdf")
    assert c.cdn_url.endswith("/" + c.r2_key)
    assert c.id in taken


def test_verify_accepts_only_the_known_file(tmp_path, monkeypatch):
    f = tmp_path / "x.pdf"
    f.write_bytes(b"release")
    assert not nsa.verify(str(f))
    monkeypatch.setattr(nsa, "EXPECTED_SHA256", hashlib.sha256(b"release").hexdigest())
    assert nsa.verify(str(f))
