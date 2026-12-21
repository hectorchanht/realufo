import json, shutil
import pytest
import ingest.resync as rs

PDF_OLD = b"%PDF-1.7 old " + b"a" * 2000
PDF_NEW = b"%PDF-1.7 new " + b"b" * 2000


def _data(tmp_path, n=3):
    assets = [{"t": "PDF", "ti": f"FOIA {i}", "u": f"https://assets.realufo.org/pdfs/aaro/f{i}.pdf",
               "s": f"https://www.aaro.mil/f{i}.pdf"} for i in range(n)]
    assets.append({"t": "VID", "ti": "clip", "u": "https://assets.realufo.org/videos/aaro/v.mp4",
                   "s": "https://www.dvidshub.net/video/1"})          # page source, not a file: never resynced
    (tmp_path / "aaro.json").write_text(json.dumps({"v1": {"assets": assets}}))
    return str(tmp_path)


@pytest.fixture
def world(monkeypatch):
    """official = bytes at the agency URL, r2 = our bucket; records every write."""
    w = {"official": {}, "r2": {}, "puts": [], "sql": []}
    def download(url, dest):
        if url not in w["official"]:
            raise RuntimeError("403")
        open(dest, "wb").write(w["official"][url])
    def get(key, dest):
        if key not in w["r2"]:
            raise RuntimeError("404")
        open(dest, "wb").write(w["r2"][key])
    def put(key, path, ctype):
        w["puts"].append(key); w["r2"][key] = open(path, "rb").read()
    monkeypatch.setattr(rs.fetch, "download", download)
    monkeypatch.setattr(rs.r2, "get", get)
    monkeypatch.setattr(rs.r2, "put", put)
    monkeypatch.setattr(rs.d1, "execute", lambda sql: w["sql"].append(sql))
    return w


def test_targets_are_file_sources_only(tmp_path):
    keys = [c.r2_key for c in rs.targets(_data(tmp_path), ["aaro"])]
    assert keys == ["pdfs/aaro/f0.pdf", "pdfs/aaro/f1.pdf", "pdfs/aaro/f2.pdf"]


def test_drifted_file_is_remirrored_and_ocr_requeued(tmp_path, world):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = PDF_NEW
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    tally = rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q"))
    assert tally == {"resynced": 1}
    assert world["r2"]["pdfs/aaro/f0.pdf"] == PDF_NEW
    assert len(world["sql"]) == 1 and "record_ocr" in world["sql"][0] and "f0.pdf" in world["sql"][0]


def test_identical_file_is_left_alone(tmp_path, world):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = PDF_OLD
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    assert rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"same": 1}
    assert world["puts"] == [] and world["sql"] == []


def test_dry_run_reports_drift_without_writing(tmp_path, world):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = PDF_NEW
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    assert rs.run(per_run=5, dry_run=True, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"drift": 1}
    assert world["puts"] == [] and world["r2"]["pdfs/aaro/f0.pdf"] == PDF_OLD


def test_html_error_page_never_overwrites_the_mirror(tmp_path, world):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = b"<HTML><TITLE>Access Denied</TITLE>" + b" " * 2000
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    assert rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"rejected": 1}
    assert world["puts"] == []


def test_unreadable_source_is_counted_not_written(tmp_path, world):
    d = _data(tmp_path, 1)
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    assert rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"unreadable": 1}
    assert world["puts"] == []


def test_failed_write_is_reported_and_exits_nonzero(tmp_path, world, monkeypatch):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = PDF_NEW
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    monkeypatch.setattr(rs.r2, "put", lambda *a: (_ for _ in ()).throw(RuntimeError("10001")))
    assert rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"failed": 1}
    assert world["r2"]["pdfs/aaro/f0.pdf"] == PDF_OLD
    monkeypatch.setattr(rs, "run", lambda *a, **k: {"failed": 1})
    with pytest.raises(SystemExit) as e:
        rs.main([])
    assert e.value.code == 1                                 # no silent breakage in the job log


def test_rotation_covers_every_file_and_queue_is_always_checked(tmp_path):
    ts = rs.targets(_data(tmp_path, 5), ["aaro"])
    seen = set()
    for day in range(3):
        seen |= {c.r2_key for c in rs.pick(ts, 2, day)}
    assert seen == {c.r2_key for c in ts}                  # ceil(5/2) = 3 days covers all
    day0 = {c.r2_key for c in rs.pick(ts, 2, 0, queue=["pdfs/aaro/f4.pdf"])}
    assert "pdfs/aaro/f4.pdf" in day0 and len(day0) == 3
    assert [c.r2_key for c in rs.pick(ts, 2, 0, only="f3")] == ["pdfs/aaro/f3.pdf"]


def test_queue_file_names_the_aaro_24_f_1426_drift():
    assert "pdfs/aaro/24-F-1426.pdf" in rs.read_queue()
    assert "pdfs/aaro/24-F-1426.pdf" in {c.r2_key for c in rs.targets()}


def test_truncated_file_never_overwrites_the_mirror(tmp_path, world):
    d = _data(tmp_path, 1)
    world["official"]["https://www.aaro.mil/f0.pdf"] = b"%PDF-1.7 cut"    # magic ok, body missing
    world["r2"]["pdfs/aaro/f0.pdf"] = PDF_OLD
    assert rs.run(per_run=5, day=0, data_dir=d, queue_path=str(tmp_path / "q")) == {"rejected": 1}
    assert world["puts"] == []


def _derived_db():
    """In-memory D1 stand-in built from the real migration DDL of every table requeue_sql touches."""
    import os, re, sqlite3
    mig = os.path.join(os.path.dirname(__file__), "..", "..", "..", "db", "migrations")
    want = {"record_ocr", "record_text", "text_index", "record_tldr"}
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE records (id TEXT PRIMARY KEY)")
    db.execute("CREATE TABLE assets (record_id TEXT, role TEXT, cdn_url TEXT)")
    for f in sorted(os.listdir(mig)):
        for stmt in re.sub(r"--[^\n]*", "", open(os.path.join(mig, f)).read()).split(";"):
            body = stmt.strip()
            m = re.match(r"CREATE TABLE (?:IF NOT EXISTS )?(\w+)", body)
            if m and m.group(1) in want:
                db.execute(body); want.discard(m.group(1))
    assert not want, f"migrations no longer define {want}"
    for rid, url in (("A-1", "https://assets.realufo.org/pdfs/aaro/a1.pdf"),
                     ("B-2", "https://assets.realufo.org/pdfs/aaro/b2.pdf")):
        db.execute("INSERT INTO records VALUES (?)", (rid,))
        db.execute("INSERT INTO assets VALUES (?, 'full', ?)", (rid, url))
        db.execute("INSERT INTO record_ocr(record_id,pages,ocr_pages,chars,engine) VALUES (?,2,0,9,'pdf')", (rid,))
        db.execute("INSERT INTO record_text(record_id,pages,total_pages) VALUES (?,'[]',2)", (rid,))
        db.execute("INSERT INTO text_index(record_id,status) VALUES (?,'indexed')", (rid,))
        db.execute("INSERT INTO record_tldr(record_id,bullets,one_liner,input_hash) VALUES (?,'[]','x','h')", (rid,))
    return db


def test_requeue_drops_every_derived_text_row_of_that_record_only():
    # 2026-12-21: 24-F-1426 was re-mirrored, but its old record_text + TL;DR (quoting a name
    # AARO has since redacted) stayed live: ocr keeps record_text when no page needs OCR,
    # and fulltext/tldr only fill records that have no row.
    db = _derived_db()
    db.executescript(rs.requeue_sql("https://assets.realufo.org/pdfs/aaro/a1.pdf"))
    def rows(t, rid): return db.execute(f"SELECT count(*) FROM {t} WHERE record_id=?", (rid,)).fetchone()[0]
    for t in ("record_ocr", "record_text", "record_tldr"):
        assert rows(t, "A-1") == 0, f"{t} kept stale row"
        assert rows(t, "B-2") == 1, f"{t} lost an unrelated row"
    status = dict(db.execute("SELECT record_id, status FROM text_index"))
    assert status == {"A-1": "failed", "B-2": "indexed"}
