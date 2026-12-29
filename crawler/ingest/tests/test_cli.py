import pytest

from ingest import cli
from ingest.models import Candidate, R2_BASE

def _c(cid, url):
    return Candidate(id=cid, archive="wargov", agency="CIA", agency_full="CIA", title="t",
                     summary="", incident_date="", location="", doc_date="", kind="pdf",
                     redacted=0, virin="", r2_key=url[len(R2_BASE) + 1:], cdn_url=url,
                     mime="application/pdf", thumb_url="")

def test_build_plan_keeps_only_unregistered_urls():
    a = _c("A", f"{R2_BASE}/pdfs/wargov/a.pdf")
    b = _c("B", f"{R2_BASE}/pdfs/wargov/b.pdf")
    plan = cli.build_plan({"A"}, {a.cdn_url}, [a, b])
    assert [c.id for c in plan] == ["B"]      # a already registered by url


def test_run_isolates_source_failure(monkeypatch):
    monkeypatch.setattr(cli.d1, "load_existing", lambda: (set(), set()))

    def fake_load_source(slug, taken, work):
        if slug == "aaro":
            raise RuntimeError("boom")
        return [], {}

    monkeypatch.setattr(cli, "_load_source", fake_load_source)

    summary = cli.run(["aaro", "nara"], dry_run=True)

    assert "aaro" in summary and "nara" in summary
    assert summary["aaro"]["failed"] == 1
    assert "error" in summary["aaro"]
    assert summary["nara"]["failed"] == 0


def _run(monkeypatch, cands, mirror_ok=lambda c: True, existing=(), **kw):
    """cli.run with network and D1 faked; returns (summary, applied SQL texts, mirrored ids)."""
    applied, mirrored = [], []
    monkeypatch.setattr(cli.d1, "load_existing", lambda: (set(), set(existing)))
    monkeypatch.setattr(cli.d1, "apply_sql", lambda p: applied.append(open(p).read()))
    monkeypatch.setattr(cli, "_load_source", lambda slug, taken, work: (cands, {"label": "L"}))

    def mirror(c, work):
        mirrored.append(c.id)
        return mirror_ok(c)
    monkeypatch.setattr(cli.r2, "mirror", mirror)
    return cli.run(["wargov"], **kw), applied, mirrored


def test_run_registers_only_files_that_reached_r2(monkeypatch):
    a, b = _c("REC-A", f"{R2_BASE}/pdfs/wargov/a.pdf"), _c("REC-B", f"{R2_BASE}/pdfs/wargov/b.pdf")
    summary, applied, _ = _run(monkeypatch, [a, b], mirror_ok=lambda c: c.id == "REC-A")
    assert summary["wargov"] == {"new": 2, "mirrored": 1, "failed": 1}
    assert len(applied) == 1
    assert "'REC-A'" in applied[0] and "REC-B" not in applied[0]


def test_run_writes_nothing_when_no_file_reached_r2(monkeypatch):
    summary, applied, _ = _run(monkeypatch, [_c("A", f"{R2_BASE}/pdfs/wargov/a.pdf")], mirror_ok=lambda c: False)
    assert summary["wargov"]["failed"] == 1 and applied == []


def test_dry_run_neither_uploads_nor_writes(monkeypatch):
    summary, applied, mirrored = _run(monkeypatch, [_c("A", f"{R2_BASE}/pdfs/wargov/a.pdf")], dry_run=True)
    assert summary["wargov"]["new"] == 1
    assert applied == [] and mirrored == []


def test_limit_counts_new_files_not_registered_ones(monkeypatch):
    cs = [_c(i, f"{R2_BASE}/pdfs/wargov/{i}.pdf") for i in "ABC"]
    _, _, mirrored = _run(monkeypatch, cs, existing=[cs[0].cdn_url], limit=1)
    assert mirrored == ["B"]


def test_nara_uses_the_snapshot_only_when_the_api_gives_nothing(monkeypatch):
    monkeypatch.setattr(cli.snapshot, "candidates", lambda slug, data, taken: ["snap"])
    monkeypatch.setattr(cli.nara_api, "candidates", lambda taken: ["live"])
    assert cli._load_source("nara", set(), "")[0] == ["live"]
    monkeypatch.setattr(cli.nara_api, "candidates", lambda taken: [])
    assert cli._load_source("nara", set(), "") == (["snap"], cli.snapshot.ARCHIVE_ROWS["nara"])


@pytest.mark.parametrize("failed,code", [(0, 0), (1, 1)])
def test_main_exit_code_reports_failures(monkeypatch, failed, code):
    seen = []
    monkeypatch.setattr(cli, "run", lambda sources, dry, limit: seen.append((sources, dry, limit)) or {
        "nsa": {"new": 1, "mirrored": 1 - failed, "failed": failed}})
    with pytest.raises(SystemExit) as e:
        cli.main(["--sources", "nsa, ,fbi", "--dry-run", "--limit", "3"])
    assert e.value.code == code
    assert seen == [(["nsa", "fbi"], True, 3)]
