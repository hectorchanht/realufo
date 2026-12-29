import io
import json

import pytest

from ingest import countries
from ingest.countries import (COUNTRIES, RECORD_FIELDS, build_country_sql,
                              build_error_sql, content_hash, geipan_date,
                              load_catalog, parse_chile_posts,
                              parse_geipan_xlsx, parse_tna_records)

GEIPAN_HEADER = ["ID Etude de Cas", "Titre du Cas", "Détails", "Année",
                 "Identification", "Classification", "Code département",
                 "Date d'observation", "Département", "Document pour cas",
                 "Cas contenant des documents", "Nouveau cas", "Cas revisité",
                 "Latitude", "Longitude", "Phénomène", "Région",
                 "Temoignage associé", "Type de cas"]


def _geipan_xlsx(rows):
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(GEIPAN_HEADER)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _geipan_row(case_id="1951-06-00002", date="15/06/1951", details="L'objet"):
    return [case_id, "VILLE (85) 15.06.1951", details, 1951, "ident", "B",
            "85", date, "Vendée", "", "Non", "Non", "Non", "46.4", "-0.7",
            "phénomène", "Pays de la Loire", "", "Observation terrestre"]


def test_geipan_date_normalisation():
    assert geipan_date("15/06/1951", 1951) == "1951-06-15"
    assert geipan_date("--/08/1947", 1947) == "1947-08"
    assert geipan_date("--/--/1937", 1937) == "1937"
    assert geipan_date("", 1960) == "1960"
    assert geipan_date(None, None) is None


def test_parse_geipan_xlsx(monkeypatch):
    import ingest.countries as c
    rows = [_geipan_row(f"19{i:02d}-01-{i:05d}") for i in range(1001)]
    rows[0] = _geipan_row(details="x" * 5000)
    records = parse_geipan_xlsx(_geipan_xlsx(rows))
    assert len(records) == 1001
    r = records[0]
    assert r["country"] == "geipan" and r["external_id"] == "1951-06-00002"
    assert r["record_date"] == "1951-06-15" and r["classification"] == "B"
    assert r["region"] == "Pays de la Loire · Vendée"
    assert r["agency"] == "GEIPAN / CNES"
    assert r["source_url"] == "https://www.cnes-geipan.fr/fr/cas/1951-06-00002"
    assert len(r["summary"]) == 4000  # capped


def test_parse_geipan_rejects_truncated_export():
    with pytest.raises(ValueError, match="suspiciously small"):
        parse_geipan_xlsx(_geipan_xlsx([_geipan_row()]))


def test_parse_tna_records_dedups_and_shapes():
    raw = [
        {"id": "C1230018", "title": "UFOs", "citableReference": None,
         "coveringDates": "1968 Jan", "department": "AIR",
         "heldBy": ["The National Archives, Kew"],
         "context": "Air Ministry papers.", "description": "UFOs."},
        {"id": "C1230018", "title": "dupe from second query"},
        {"id": "C9", "title": "", "description": "fallback title text",
         "citableReference": "DEFE 24/1", "department": "DEFE",
         "coveringDates": "1970", "heldBy": [], "context": ""},
        {"id": "", "title": "no id"},
    ]
    records = parse_tna_records(raw)
    assert [r["external_id"] for r in records] == ["C1230018", "C9"]
    assert records[0]["record_date"] == "1968 Jan"
    assert records[0]["agency"] == "The National Archives · AIR"
    assert records[0]["source_url"].endswith("/details/r/C1230018")
    assert "Held by The National Archives, Kew." in records[0]["summary"]
    assert records[1]["title"] == "DEFE 24/1 — fallback title text"


def test_parse_chile_posts_strips_html():
    posts = [{"id": 3922, "date": "2026-12-04T16:04:21",
              "link": "https://sefaa.dgac.gob.cl/2026/12/04/casos/",
              "title": {"rendered": "Casos &amp; Noviembre 2026"},
              "excerpt": {"rendered": ""},
              "content": {"rendered": "<p>Se resolvieron <b>tres</b> casos.</p>"}}]
    (r,) = parse_chile_posts(posts)
    assert r["external_id"] == "3922" and r["record_date"] == "2026-12-04"
    assert r["title"] == "Casos & Noviembre 2026"
    assert r["summary"] == "Se resolvieron tres casos."
    assert r["classification"] == "Casos resueltos"
    assert r["agency"] == "SEFAA / DGAC"


def test_catalog_seed_schema_and_counts():
    by_country = load_catalog()
    assert set(by_country) == {"argentina", "brazil", "canada", "italy",
                               "peru", "spain", "nz", "uruguay"}
    counts = {c: len(v) for c, v in by_country.items()}
    assert counts == {"argentina": 3, "brazil": 17, "canada": 5, "italy": 4,
                      "peru": 3, "spain": 3, "nz": 5, "uruguay": 3}
    for country, records in by_country.items():
        ids = [r["external_id"] for r in records]
        assert len(set(ids)) == len(ids), country
        for r in records:
            assert set(r) == set(RECORD_FIELDS)
            assert r["country"] == country and r["title"] and r["source_url"]
            assert r["source_url"].startswith("http")
            assert "release.realufo.org" not in r["source_url"]
            assert "github" not in r["source_url"]


def test_country_meta_covers_all_eleven():
    assert set(COUNTRIES) == {"argentina", "brazil", "canada", "chile",
                              "geipan", "italy", "peru", "spain", "uk", "nz",
                              "uruguay"}
    assert COUNTRIES["geipan"]["status"] == "active"
    assert COUNTRIES["chile"]["status"] == "active"
    assert COUNTRIES["uk"]["status"] == "historical"
    assert COUNTRIES["brazil"]["status"] == "historical"
    assert COUNTRIES["canada"]["status"] == "closed"
    assert COUNTRIES["spain"]["status"] == "closed"
    for c in ("argentina", "italy", "peru", "nz", "uruguay"):
        assert COUNTRIES[c]["status"] == "catalog"
    assert {c for c, m in COUNTRIES.items() if m["kind"] == "full"} == \
        {"geipan", "uk", "chile"}


def _rec(country="geipan", eid="x1", title="O'Brien case"):
    return {k: None for k in RECORD_FIELDS} | {
        "country": country, "external_id": eid, "title": title,
        "source_url": "https://example.gov/x"}


def test_content_hash_stable_and_order_insensitive():
    a, b = _rec(eid="a"), _rec(eid="b", title="other")
    assert content_hash([a, b]) == content_hash([b, a])
    assert content_hash([a, b]) != content_hash([a])
    assert content_hash([a]) != content_hash([_rec(eid="a", title="changed")])


def test_build_country_sql_escapes_and_deletes_vanished_for_full():
    sql, hash_, changed = build_country_sql(
        "geipan", [_rec()], "2026-12-16T00:00:00Z", prev=None)
    assert "O''Brien case" in sql
    assert "INSERT OR REPLACE INTO country_records" in sql
    assert "DELETE FROM country_records WHERE country='geipan'" in sql
    assert "INSERT INTO country_sources" in sql and "'active'" in sql
    assert changed and hash_ == content_hash([_rec()])


def test_build_country_sql_catalog_never_deletes_and_keeps_last_changed():
    rec = _rec(country="peru")
    prev = {"content_hash": content_hash([rec]),
            "last_changed": "2026-01-01T00:00:00Z", "record_count": 1}
    sql, _, changed = build_country_sql("peru", [rec], "2026-12-16T00:00:00Z",
                                        prev)
    assert "DELETE" not in sql
    assert not changed and "'2026-01-01T00:00:00Z'" in sql


def test_build_country_sql_chunks_under_d1_statement_cap():
    records = [_rec(eid=f"id{i}", title="t" * 100) |
               {"summary": "s" * 4000} for i in range(300)]
    sql, _, _ = build_country_sql("geipan", records, "2026-12-16T00:00:00Z",
                                  prev=None)
    for stmt in sql.split(";\n"):
        assert len(stmt.encode()) < 100_000
    assert sql.count("INSERT OR REPLACE INTO country_records") > 1


def test_build_error_sql_preserves_hash_and_count():
    prev = {"content_hash": "abc", "last_changed": "2026-01-01T00:00:00Z",
            "record_count": 42}
    sql = build_error_sql("uk", "2026-12-16T00:00:00Z", prev, "boom 'x'")
    assert "'abc'" in sql and "42" in sql and "boom ''x''" in sql
    assert "country_records" not in sql


# A partial harvest must raise: the refresh deletes rows that vanished upstream.

def _chile_http(monkeypatch, pages, total):
    urls = []

    def get(url, timeout=60):
        urls.append(url)
        page = len(urls)
        if page > len(pages):
            return 500, {}, b""
        posts = [{"id": i, "title": {"rendered": f"Caso {i}"}} for i in pages[page - 1]]
        return 200, {"x-wp-totalpages": "2", "x-wp-total": str(total)}, json.dumps(posts).encode()
    monkeypatch.setattr(countries, "http_get", get)
    return urls


def test_fetch_chile_reads_every_page(monkeypatch):
    urls = _chile_http(monkeypatch, [[1, 2], [3]], total=3)
    assert [r["external_id"] for r in countries.fetch_chile()] == ["1", "2", "3"]
    assert [u.rsplit("=", 1)[1] for u in urls] == ["1", "2"]


def test_fetch_chile_raises_on_a_failed_or_short_harvest(monkeypatch):
    _chile_http(monkeypatch, [[1, 2]], total=3)             # page 2 answers 500
    with pytest.raises(RuntimeError):
        countries.fetch_chile()
    _chile_http(monkeypatch, [[1], [3]], total=3)           # both pages 200, one post missing
    with pytest.raises(ValueError):
        countries.fetch_chile()


def test_fetch_uk_retries_once_then_raises(monkeypatch):
    calls = []
    monkeypatch.setattr(countries.time, "sleep", lambda s: None)
    monkeypatch.setattr(countries, "http_get", lambda url, timeout=60: calls.append(url) or (503, {}, b""))
    with pytest.raises(RuntimeError):
        countries.fetch_uk()
    assert len(calls) == 2


def test_fetch_uk_refuses_a_suspiciously_small_harvest(monkeypatch):
    monkeypatch.setattr(countries.time, "sleep", lambda s: None)
    monkeypatch.setattr(countries, "http_get", lambda url, timeout=60: (200, {}, b'{"records": [], "count": 0}'))
    with pytest.raises(ValueError):
        countries.fetch_uk()


# --- main(): the weekly refresh writes production D1 ---

def _refresh(monkeypatch, fetchers, argv):
    """countries.main with network and D1 faked; returns (exit code, applied SQL texts)."""
    applied = []
    monkeypatch.setattr(countries, "_d1_json", lambda sql: [
        {"country": "uk", "record_count": 40, "content_hash": "oldhash", "last_changed": "2026-01-01"}])
    monkeypatch.setattr(countries, "apply_sql", lambda p: applied.append(open(p, encoding="utf-8").read()))
    monkeypatch.setattr(countries, "fetch_country", lambda c: fetchers[c]())
    return countries.main(argv), applied


def _boom():
    raise RuntimeError("HTTP 503")


def _one_brazil():
    return load_catalog()["brazil"][:1], []


def test_failed_country_keeps_its_records_and_the_others_still_refresh(monkeypatch):
    code, applied = _refresh(monkeypatch, {"uk": _boom, "brazil": _one_brazil},
                             ["--live", "--countries", "uk,brazil"])
    assert code == 1                       # the workflow opens its failure issue on this
    uk, brazil = applied
    assert "country_records" not in uk     # nothing deleted or replaced
    assert "HTTP 503" in uk and "oldhash" in uk and "40" in uk
    assert "INSERT OR REPLACE INTO country_records" in brazil


def test_dead_link_fails_the_run_but_is_recorded(monkeypatch):
    recs = load_catalog()["brazil"][:1]
    code, applied = _refresh(monkeypatch, {"brazil": lambda: (recs, ["dead link https://x (HTTP 404)"])},
                             ["--live", "--countries", "brazil"])
    assert code == 1
    assert "dead link https://x (HTTP 404)" in applied[0]


def test_country_dry_run_writes_nothing(monkeypatch):
    code, applied = _refresh(monkeypatch, {"uk": _boom, "brazil": _one_brazil},
                             ["--dry-run", "--countries", "uk,brazil"])
    assert code == 1 and applied == []


def test_unknown_country_is_refused_before_any_fetch(monkeypatch):
    with pytest.raises(SystemExit) as e:
        _refresh(monkeypatch, {}, ["--live", "--countries", "atlantis"])
    assert e.value.code == 2


def test_catalog_link_check_separates_dead_blocked_and_unreachable(monkeypatch):
    recs = [{"source_url": f"https://x/{n}#a"} for n in ("dead", "wall", "slow", "ok")]
    monkeypatch.setattr(countries, "load_catalog", lambda: {"brazil": recs})

    def status(url):
        if url.endswith("slow"):
            raise TimeoutError("slow")
        return {"dead": 404, "wall": 403, "ok": 200}[url.rsplit("/", 1)[1]]
    monkeypatch.setattr(countries, "http_status", status)
    got, errors = countries.fetch_catalog("brazil", delay=0)
    assert got == recs
    assert errors == ["dead link https://x/dead (HTTP 404)"]
