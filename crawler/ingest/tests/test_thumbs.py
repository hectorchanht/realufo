import pytest

from ingest import thumbs
from ingest.thumbs import todo, insert_sql

def _row(id, mime, role_url="u"):
    return {"id": id, "archive": "wargov", "kind": "x", "cdn_url": role_url, "mime": mime}

def test_todo_classifies_dedupes_and_limits_per_kind():
    rows = [_row("V1", "video/mp4", "full"), _row("V1", "video/mp4", "orig"),
            _row("V2", "video/mp4"), _row("I1", "image/jpeg"),
            _row("P1", "application/pdf"), _row("Z1", "text/plain")]
    got = todo(rows, limit=1)
    assert [(r["id"], r["media"]) for r in got] == [("V1", "video"), ("I1", "image"), ("P1", "pdf")]
    assert got[0]["cdn_url"] == "full" and got[0]["key"] == "thumbs/wargov/V1.jpg"

def test_insert_sql_is_idempotent_and_escaped():
    sql = insert_sql({"id": "O'X", "key": "thumbs/aaro/O'X.jpg"})
    assert "'thumb'" in sql and "WHERE NOT EXISTS" in sql and "O''X" in sql
    assert "https://assets.realufo.org/thumbs/aaro/" in sql

def test_crop_filter_keeps_valid_axis_only():
    from ingest.thumbs import crop_filter
    log = lambda c: f"[Parsed_cropdetect_0] x1:0 ... crop=999:999:0:0\n... crop={c}\n"
    assert crop_filter(log("606:-1078:656:1080")) == "crop=606:ih:656:0,"   # pillarbox, dark rows
    assert crop_filter(log("-1078:-1918:1080:1920")) == ""                 # all-black sample
    assert crop_filter(log("1280:528:0:96")) == "crop=1280:528:0:96,"      # letterbox, both valid
    assert crop_filter("no detection") == ""

def test_duration_sql_parses_ffprobe_or_skips():
    from ingest.thumbs import duration_sql
    assert duration_sql(962, "49.375000") == "UPDATE assets SET duration=49.375 WHERE id=962;"
    assert duration_sql(1, "N/A") is None and duration_sql(1, "") is None and duration_sql(1, "0") is None

def test_small_key_names_the_400px_webp_sibling():
    from ingest.thumbs import small_key
    assert small_key("https://assets.realufo.org/thumbs/wargov/NASA-UAP-VM005.jpg") == "thumbs/wargov/NASA-UAP-VM005-400.webp"
    assert small_key("https://assets.realufo.org/images/aaro/A B.PNG") == "images/aaro/A B-400.webp"
    assert small_key("https://assets.realufo.org/pdf-thumbs/nara/x.jpeg") == "pdf-thumbs/nara/x-400.webp"
    assert small_key("https://example.com/thumbs/x.jpg") is None          # not our CDN
    assert small_key("https://assets.realufo.org/thumbs/x-400.webp") is None  # already small / not a raster we resize

def test_small_pass_makes_only_missing_siblings_and_keeps_going_on_failure():
    from ingest.thumbs import small_pass
    B = "https://assets.realufo.org"
    urls = [f"{B}/thumbs/a/1.jpg", f"{B}/thumbs/a/1.jpg",   # duplicate (two records share it)
            f"{B}/thumbs/a/2.jpg", f"{B}/images/a/3.png", "https://elsewhere/x.jpg"]
    have = {f"{B}/thumbs/a/2-400.webp"}
    made = []
    def make(url, key):
        if key.endswith("3-400.webp"):
            raise RuntimeError("bad png")
        made.append(key)
    assert small_pass(urls, exists=lambda u: u in have, make=make) == (1, 1)
    assert made == ["thumbs/a/1-400.webp"]

def test_crop_sql_stores_box_or_empty():
    from ingest.thumbs import crop_sql
    assert crop_sql(7, "crop=616:1080:652:0") == "UPDATE assets SET crop='616:1080:652:0' WHERE id=7;"
    assert crop_sql(7, None) == "UPDATE assets SET crop='' WHERE id=7;"

def _page(path, fill, text=False):
    from PIL import Image, ImageDraw
    im = Image.new("L", (200, 260), fill)
    if text:
        d = ImageDraw.Draw(im)
        for y in range(20, 240, 12):
            d.text((15, y), "UNCLASSIFIED MEMORANDUM FOR RECORD 1949", fill=0)
    im.save(path)
    return str(path)

def test_blank_page_flags_uniform_sheets_not_text(tmp_path):
    assert thumbs.blank_page(_page(tmp_path / "black.jpg", 0))
    assert thumbs.blank_page(_page(tmp_path / "grey.jpg", 170))
    assert not thumbs.blank_page(_page(tmp_path / "memo.jpg", 255, text=True))

def test_pick_page_skips_blank_leading_pages_or_takes_the_asked_one(tmp_path):
    pages = [_page(tmp_path / "page-02.jpg", 0), _page(tmp_path / "page-03.jpg", 255, text=True),
             _page(tmp_path / "page-01.jpg", 0)]
    assert thumbs.pick_page(pages) == (pages[1], 3)
    assert thumbs.pick_page(pages, 2) == (pages[0], 2)
    blank = [_page(tmp_path / "page-1.jpg", 0), _page(tmp_path / "page-2.jpg", 0)]
    assert thumbs.pick_page(blank) == (blank[0], 1)   # all blank: page 1

def test_parse_redo_and_redo_sql():
    assert thumbs.parse_redo(["NASA-UAP-D015", "DOW-UAP-D084:8"]) == {"NASA-UAP-D015": None, "DOW-UAP-D084": 8}
    sql = thumbs.redo_sql({"id": "O'X", "key": "thumbs/wargov/O'X-p8.jpg"})
    assert sql == ("UPDATE assets SET cdn_url='https://assets.realufo.org/thumbs/wargov/O''X-p8.jpg' "
                   "WHERE record_id='O''X' AND role='thumb';")

def test_dangling_repairs_missing_thumb_files_in_place_and_leaves_present_ones():
    from ingest.thumbs import dangling
    B = "https://assets.realufo.org"
    rows = [{**_row("P1", "application/pdf", f"{B}/pdfs/wargov/P1.pdf"), "thumb_url": f"{B}/pdf-thumbs/wargov/P1 a.jpg"},
            {**_row("P1", "application/pdf", "orig"), "thumb_url": f"{B}/pdf-thumbs/wargov/P1 a.jpg"},  # one row per record
            {**_row("P2", "application/pdf"), "thumb_url": f"{B}/pdf-thumbs/wargov/P2.jpg"}]
    gone = {f"{B}/pdf-thumbs/wargov/P1 a.jpg"}
    got = dangling(rows, missing=lambda u: u in gone)
    assert [(r["id"], r["key"], r["fix"]) for r in got] == [("P1", "pdf-thumbs/wargov/P1 a.jpg", True)]
    assert got[0]["cdn_url"].endswith("/pdfs/wargov/P1.pdf")  # rendered from the record's PDF

def test_dangling_select_only_reads_live_thumbs_on_our_cdn():
    from ingest.thumbs import DANGLING_SELECT
    from ingest.models import R2_BASE
    assert "r.status='live'" in DANGLING_SELECT and f"LIKE '{R2_BASE}/%'" in DANGLING_SELECT
    assert "t.role='thumb'" in DANGLING_SELECT and "thumb_url" in DANGLING_SELECT

def test_head_missing_is_true_only_on_404(monkeypatch):
    import urllib.error, urllib.request
    from ingest import fetch
    def opener(code):
        def f(req, timeout):
            if code == 200:
                return object()
            if code is None:
                raise TimeoutError("slow")
            raise urllib.error.HTTPError(req.full_url, code, "x", {}, None)
        return f
    for code, want in ((404, True), (410, True), (200, False), (503, False), (None, False)):
        monkeypatch.setattr(urllib.request, "urlopen", opener(code))
        assert fetch.head_missing("https://assets.realufo.org/a b.jpg") is want, code


# --- main(): the daily step that writes R2 and production D1 ---

def _thumbs_main(monkeypatch, tmp_path, rows, argv=(), dangling_rows=(), broken=()):
    """thumbs.main with ffmpeg, R2 and D1 faked; returns (exit code, applied SQL texts, uploaded keys)."""
    applied, put = [], []

    def d1_json(sql):
        if sql == " ".join(thumbs.SELECT.split()):
            return list(rows)
        if sql == " ".join(thumbs.DANGLING_SELECT.split()):
            return list(dangling_rows)
        return []

    def render(row, out, work):
        if row["id"] in broken:
            raise RuntimeError("bad file")
        open(out, "w").write("jpg")
        return 1
    monkeypatch.setattr(thumbs.d1, "_d1_json", d1_json)
    monkeypatch.setattr(thumbs.d1, "apply_sql", lambda p: applied.append(open(p).read()))
    monkeypatch.setattr(thumbs.r2, "put", lambda key, path, mime: put.append(key))
    monkeypatch.setattr(thumbs.fetch, "head_missing", lambda url: True)
    monkeypatch.setattr(thumbs, "render", render)
    with pytest.raises(SystemExit) as e:
        thumbs.main(["--out", str(tmp_path), *argv])
    return e.value.code, applied, put


def test_one_bad_file_fails_the_step_but_the_rest_are_saved(monkeypatch, tmp_path):
    code, applied, put = _thumbs_main(monkeypatch, tmp_path,
                                      [_row("BAD", "image/jpeg"), _row("GOOD", "image/jpeg")], broken={"BAD"})
    assert code == 1                       # red step: ingest-failures records it
    assert put == ["thumbs/wargov/GOOD.jpg"]
    assert len(applied) == 1 and "'GOOD'" in applied[0] and "BAD" not in applied[0]


def test_thumbs_dry_run_writes_nothing(monkeypatch, tmp_path):
    code, applied, put = _thumbs_main(monkeypatch, tmp_path, [_row("A", "image/jpeg")], ["--dry-run"])
    assert (code, applied, put) == (0, [], [])


def test_missing_thumb_file_is_repaired_in_place_without_a_new_row(monkeypatch, tmp_path):
    lost = {**_row("LOST", "image/jpeg"), "thumb_url": "https://assets.realufo.org/thumbs/old/LOST-p2.jpg"}
    code, applied, put = _thumbs_main(monkeypatch, tmp_path, [], dangling_rows=[lost])
    assert (code, applied, put) == (0, [], ["thumbs/old/LOST-p2.jpg"])
