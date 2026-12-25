import glob, json, os, sqlite3, subprocess
import pytest
import ingest.db_fixes as fx

FIX = "UPDATE records SET summary=\n'It''s new; -- really\n\nWHERE id = two'\nWHERE id IN ('A-1');\n-- UPDATE records SET summary='old' WHERE id IN ('A-1');\n"
NEW = "It's new; -- really\n\nWHERE id = two"


@pytest.fixture
def live(monkeypatch):
    """Live D1 stand-in: a real sqlite behind the d1 wrappers."""
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute(f"CREATE TABLE records (id TEXT PRIMARY KEY, {', '.join(fx.COLUMNS)})")
    db.execute("CREATE TABLE text_index (record_id TEXT, status TEXT)")
    db.execute("CREATE TABLE record_tldr (record_id TEXT, lang TEXT, bullets TEXT, one_liner TEXT, card_url TEXT)")
    for i in ("A-1", "B-2"):
        db.execute("INSERT INTO records(id,title,summary) VALUES (?,'t','old')", (i,))
        db.execute("INSERT INTO text_index VALUES (?,'indexed')", (i,))
        db.execute("INSERT INTO record_tldr VALUES (?,'en','[\"a\",\"b\",\"c\"]','joke','card')", (i,))
    monkeypatch.setattr(fx.d1, "_d1_json", lambda s: [dict(r) for r in db.execute(s)])
    monkeypatch.setattr(fx.d1, "apply_sql", lambda p: db.executescript(open(p).read()))
    monkeypatch.setattr(fx.d1, "execute", lambda s: db.executescript(s))
    return db


def _file(tmp_path, sql, name="f.sql"):
    p = tmp_path / name
    p.write_text(sql)
    return str(p)


def _summaries(db):
    return dict(db.execute("SELECT id, summary FROM records").fetchall())


def test_fix_is_applied_and_only_that_record_is_requeued(tmp_path, live):
    assert fx.run([_file(tmp_path, FIX)], apply=True) == ["A-1"]
    assert _summaries(live) == {"A-1": NEW, "B-2": "old"}
    assert dict(live.execute("SELECT * FROM text_index").fetchall()) == {"A-1": "failed", "B-2": "indexed"}


def test_tldr_fix_drops_only_that_card_and_keeps_the_ask_index(tmp_path, live):
    sql = """UPDATE record_tldr SET bullets='["a","it''s 300 ft up","c"]' WHERE record_id IN ('A-1');"""
    assert fx.run([_file(tmp_path, sql)], apply=True) == ["A-1"]
    rows = {r["record_id"]: (r["bullets"], r["one_liner"], r["card_url"]) for r in live.execute("SELECT * FROM record_tldr")}
    assert rows == {"A-1": ('["a","it\'s 300 ft up","c"]', "joke", None), "B-2": ('["a","b","c"]', "joke", "card")}
    assert {r["status"] for r in live.execute("SELECT * FROM text_index")} == {"indexed"}


def test_without_apply_nothing_is_written(tmp_path, live):
    assert fx.run([_file(tmp_path, FIX)]) == []
    assert _summaries(live)["A-1"] == "old"


def test_already_live_value_is_a_no_op(tmp_path, live):
    p = _file(tmp_path, FIX)
    fx.run([p], apply=True)
    assert fx.run([p], apply=True) == []


@pytest.mark.parametrize("sql", [
    "DELETE FROM records WHERE id='A-1';",
    "UPDATE records SET summary='x';",
    "UPDATE records SET summary='x' WHERE id='A-1' OR 1=1;",
    "UPDATE records SET status='live' WHERE id='A-1';",
    "UPDATE users SET title='x' WHERE id='A-1';",
    "UPDATE records SET summary='x' WHERE id='A-1; rm';",
    "UPDATE records SET summary='x WHERE id=A-1;",
    "-- nothing\n",
    "UPDATE record_tldr SET bullets='[\"a\"]' WHERE record_id='A-1';",
    "UPDATE record_tldr SET bullets='not json' WHERE record_id='A-1';",
    "UPDATE record_tldr SET input_hash='x' WHERE record_id='A-1';",
])
def test_anything_but_a_plain_fix_is_refused_before_any_write(tmp_path, live, sql):
    good, bad = _file(tmp_path, FIX), _file(tmp_path, sql, "bad.sql")
    with pytest.raises(ValueError):
        fx.run([good, bad], apply=True)
    assert _summaries(live)["A-1"] == "old"


def test_unknown_record_is_refused(tmp_path, live):
    with pytest.raises(ValueError, match="no such live record"):
        fx.run([_file(tmp_path, "UPDATE records SET title='x' WHERE id='NOPE';")], apply=True)


def test_write_that_did_not_land_fails_loud(tmp_path, live, monkeypatch):
    monkeypatch.setattr(fx.d1, "apply_sql", lambda p: None)
    with pytest.raises(RuntimeError, match="differ after apply"):
        fx.run([_file(tmp_path, FIX)], apply=True)


def test_only_files_added_since_before_run(tmp_path, monkeypatch):
    def git(*a):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=tmp_path,
                              check=True, capture_output=True, text=True).stdout.strip()
    d = tmp_path / "db" / "fixes"
    d.mkdir(parents=True)
    git("init", "-q")
    (d / "old.sql").write_text("a\n"); git("add", "."); git("commit", "-qm", "1")
    before = git("rev-parse", "HEAD")
    (d / "old.sql").write_text("b\n"); (d / "new.sql").write_text("c\n"); (d / "x.py").write_text("")
    git("add", "."); git("commit", "-qm", "2")
    monkeypatch.setattr(fx, "ROOT", str(tmp_path))
    assert [os.path.basename(p) for p in fx.added_files(before)] == ["new.sql"]
    with pytest.raises(subprocess.CalledProcessError):
        fx.added_files("0" * 40)


def test_every_committed_fix_file_passes_the_gate():
    files = glob.glob(os.path.join(fx.ROOT, "db", "fixes", "*.sql"))
    assert files
    for p in files:
        assert fx.expected(open(p, encoding="utf-8").read()), p


def test_wargov_2026_12_22_restores_the_two_rewritten_blurbs():
    p = os.path.join(fx.ROOT, "db", "fixes", "2026-12-22-wargov-rewritten-summaries.sql")
    want = fx.expected(open(p, encoding="utf-8").read())
    assert set(want) == {("FBI-UAP-D043", "summary"), ("LLE-UAP-D001", "summary")}
    assert want[("FBI-UAP-D043", "summary")].endswith("as confirmed by the Special Agents in their eyewitness account.")


def test_nara_2026_12_24_titles_equal_the_ingest_shard():
    """The live fix and the ingest data must name the same titles, or a re-ingest would differ."""
    p = os.path.join(fx.ROOT, "db", "fixes", "2026-12-24-nara-jal1628-catalog-titles.sql")
    want = fx.expected(open(p, encoding="utf-8").read())
    shard = open(os.path.join(fx.ROOT, "crawler", "ingest", "data", "nara-shard-2.json"), encoding="utf-8").read()
    assert {i[-3:] for i, _ in want} == {"008", "023", "024", "025"}
    for (i, col), title in want.items():
        assert col == "title"
        assert json.dumps(title, ensure_ascii=False) in shard, i
