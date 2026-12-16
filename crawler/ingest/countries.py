"""Country-archive self-update: the 11 /archive/<country> pages.

Full-corpus sources (fetched whole, vanished rows deleted):
  geipan  GEIPAN official XLSX export (cnes-geipan.fr) — ~3,400 cases
  uk      UK National Archives Discovery API (queries from the release
          repo's scripts/harvest-tna.py) — ~900 catalog records
  chile   SEFAA WordPress REST, category 12 "Casos resueltos" — ~106 posts

Catalog countries (brazil + argentina/canada/italy/peru/spain/nz/uruguay):
no machine-readable corpus (closed/historical, or CAPTCHA-gated like
Brazil's Dibrarq), so records are the official catalog links seeded in
data/country_catalog.json, health-checked weekly. A dead official link is
a loud per-country error; the records are still upserted.

Writes D1 country_records / country_sources (db/migrations/0055) via
wrangler, same pattern as ingest.d1. Run from crawler/:
  python -m ingest.countries --dry-run [--countries geipan,uk,chile]
  python -m ingest.countries --live
Exit 1 if any country failed; one failure never blocks the others.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from ingest.d1 import _d1_json, apply_sql, sql_q

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
CATALOG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "data", "country_catalog.json")

# status: active (still publishing) | historical (corpus complete, checked
# for drift) | closed (programme ended) | catalog (link records only).
COUNTRIES = {
    "geipan":    dict(status="active",     kind="full",
                      official_url="https://www.cnes-geipan.fr/fr/cas"),
    "chile":     dict(status="active",     kind="full",
                      official_url="https://sefaa.dgac.gob.cl/"),
    "uk":        dict(status="historical", kind="full",
                      official_url="https://discovery.nationalarchives.gov.uk/"),
    "brazil":    dict(status="historical", kind="catalog",
                      official_url="https://www.gov.br/arquivonacional/pt-br/canais_atendimento/sala-virtual-de-imprensa/divulgacao-de-documentos-1/divulgacao-de-documentos-ovni"),
    "canada":    dict(status="closed",     kind="catalog",
                      official_url="https://library-archives.canada.ca/eng/collection/research-help/genealogy/Pages/ufos.aspx"),
    "spain":     dict(status="closed",     kind="catalog",
                      official_url="https://ejercitodelaire.defensa.gob.es/"),
    "argentina": dict(status="catalog",    kind="catalog",
                      official_url="https://www.argentina.gob.ar/fuerzaaerea"),
    "italy":     dict(status="catalog",    kind="catalog",
                      official_url="https://www.aeronautica.difesa.it/comunicazione/UFO/"),
    "peru":      dict(status="catalog",    kind="catalog",
                      official_url="https://www.fap.mil.pe/"),
    "nz":        dict(status="catalog",    kind="catalog",
                      official_url="https://www.nzdf.mil.nz/"),
    "uruguay":   dict(status="catalog",    kind="catalog",
                      official_url="https://www.fau.mil.uy/"),
}
CADENCE = "weekly"
RECORD_FIELDS = ("country", "external_id", "title", "summary", "record_date",
                 "classification", "region", "agency", "source_url",
                 "provenance")


def _record(country, external_id, title, summary=None, record_date=None,
            classification=None, region=None, agency=None, source_url=None,
            provenance=None):
    clean = lambda v: (str(v).strip() or None) if v is not None else None
    return dict(country=country, external_id=str(external_id),
                title=clean(title), summary=clean(summary),
                record_date=clean(record_date),
                classification=clean(classification), region=clean(region),
                agency=clean(agency), source_url=clean(source_url),
                provenance=clean(provenance))


# ---------------------------------------------------------------- HTTP ---

def http_get(url, timeout=60):
    """(status, headers-lowercased, body). curl_cffi when installed (CI),
    stdlib urllib otherwise; both verified against the three APIs."""
    try:
        from curl_cffi import requests
        r = requests.get(url, impersonate="chrome", timeout=timeout)
        return r.status_code, {k.lower(): v for k, v in r.headers.items()}, r.content
    except ImportError:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
        except urllib.error.HTTPError as e:
            return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()


def http_status(url, timeout=15):
    """Status for a health check: HEAD, falling back to a ranged GET only
    when the server refuses HEAD (many gov sites 405 it). A timeout or DNS
    failure is dead on the spot — retrying it as GET doubles the stall
    (measured: one catalog sweep ran past 6 minutes that way)."""
    req = urllib.request.Request(url, headers={"User-Agent": UA}, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status
    except urllib.error.HTTPError as e:
        # 404/410 get a GET confirmation too: some gov servers 404 HEAD
        # on pages that serve fine (and a real 404 stays 404 — verified
        # against the moved gov.br OVNI portal, 2026-12-16).
        if e.code not in (403, 404, 405, 410, 501):
            return e.code
    req = urllib.request.Request(url, headers={"User-Agent": UA,
                                               "Range": "bytes=0-1023"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            r.read(1024)
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


# -------------------------------------------------------------- GEIPAN ---

GEIPAN_EXPORT = "https://www.cnes-geipan.fr/fr/cnes/export/cas"
GEIPAN_PROVENANCE = "GEIPAN / CNES official case export (XLSX), cnes-geipan.fr"


def geipan_date(raw, year):
    """'15/06/1951' -> '1951-06-15'; '--/08/1947' -> '1947-08';
    '--/--/1937' -> '1937'; unparseable -> the Année column."""
    m = re.fullmatch(r"(\d{2}|--)/(\d{2}|--)/(\d{4})", (raw or "").strip())
    if m:
        d, mo, y = m.groups()
        if d != "--" and mo != "--":
            return f"{y}-{mo}-{d}"
        if mo != "--":
            return f"{y}-{mo}"
        return y
    return str(year) if year else None


def parse_geipan_xlsx(data: bytes):
    import openpyxl
    ws = openpyxl.load_workbook(io.BytesIO(data), read_only=True).active
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h else "" for h in next(rows)]
    col = {name: i for i, name in enumerate(header)}
    need = ["ID Etude de Cas", "Titre du Cas", "Détails", "Année",
            "Classification", "Date d'observation", "Département", "Région"]
    missing = [n for n in need if n not in col]
    if missing:
        raise ValueError(f"GEIPAN export missing columns: {missing}")
    records = []
    for row in rows:
        case_id = row[col["ID Etude de Cas"]]
        if not case_id:
            continue
        case_id = str(case_id).strip()
        region = " · ".join(x for x in (
            str(row[col["Région"]] or "").strip(),
            str(row[col["Département"]] or "").strip()) if x)
        records.append(_record(
            "geipan", case_id,
            row[col["Titre du Cas"]] or case_id,
            summary=(str(row[col["Détails"]] or "").strip()[:4000] or None),
            record_date=geipan_date(row[col["Date d'observation"]],
                                    row[col["Année"]]),
            classification=row[col["Classification"]],
            region=region or None,
            agency="GEIPAN / CNES",
            source_url=f"https://www.cnes-geipan.fr/fr/cas/{case_id}",
            provenance=GEIPAN_PROVENANCE))
    if len(records) < 1000:  # truncated export must not mass-delete D1
        raise ValueError(f"GEIPAN export suspiciously small: {len(records)} rows")
    return records


def fetch_geipan():
    status, _, body = http_get(GEIPAN_EXPORT, timeout=120)
    if status != 200:
        raise RuntimeError(f"GEIPAN export HTTP {status}")
    return parse_geipan_xlsx(body)


# ------------------------------------------------------------------ UK ---

TNA_API = "https://discovery.nationalarchives.gov.uk/API/search/v1/records"
# Same queries/caps as release scripts/harvest-tna.py (921 records there).
TNA_QUERIES = ["UFO", "unidentified flying object",
               "unidentified aerial phenomena", "DEFE 24",
               "AIR 20 flying saucer", "Rendlesham", "Project Condign",
               "flying saucer"]
TNA_PROVENANCE = "UK National Archives Discovery API catalog record"


def parse_tna_records(raw_records):
    records, seen = [], set()
    for r in raw_records:
        rid = (r.get("id") or "").strip()
        if not rid or rid in seen:
            continue
        seen.add(rid)
        title = (r.get("title") or "").strip() or \
            (r.get("description") or "")[:120].strip()
        if not title:
            continue
        ref = (r.get("citableReference") or "").strip()
        held = r.get("heldBy")
        held = held[0] if isinstance(held, list) and held else (held or "")
        bits = [(r.get("description") or "").strip(),
                (r.get("context") or "").strip(),
                f"Held by {held}." if held else "",
                f"Reference {ref}." if ref else ""]
        dept = (r.get("department") or "").strip()
        records.append(_record(
            "uk", rid, f"{ref} — {title}" if ref else title,
            summary=" ".join(b for b in bits if b)[:2000] or None,
            record_date=r.get("coveringDates"),
            agency=f"The National Archives · {dept}" if dept
                   else "The National Archives",
            source_url=f"https://discovery.nationalarchives.gov.uk/details/r/{rid}",
            provenance=TNA_PROVENANCE))
    return records


def fetch_uk():
    raw = []
    for q in TNA_QUERIES:
        page, total = 0, None
        while True:
            params = {"sps.searchQuery": q, "sps.recordCollections": "Records",
                      "sps.resultsPageSize": "100", "sps.page": str(page)}
            url = TNA_API + "?" + urllib.parse.urlencode(params)
            for attempt in (1, 2):  # one retry; a partial harvest must
                try:                 # never reach the vanished-row delete
                    status, _, body = http_get(url, timeout=60)
                    if status != 200:
                        raise RuntimeError(f"HTTP {status}")
                    d = json.loads(body)
                    break
                except Exception:
                    if attempt == 2:
                        raise
                    time.sleep(2)
            recs = d.get("records", [])
            if total is None:
                total = d.get("count", 0)
            if not recs:
                break
            raw.extend(recs)
            page += 1
            if page * 100 >= (total or 0) or page * 100 > 500:
                break
            time.sleep(0.5)
    records = parse_tna_records(raw)
    if len(records) < 100:
        raise ValueError(f"TNA harvest suspiciously small: {len(records)}")
    return records


# --------------------------------------------------------------- Chile ---

SEFAA_API = "https://sefaa.dgac.gob.cl/wp-json/wp/v2/posts"
SEFAA_PROVENANCE = "SEFAA (DGAC) WordPress REST API, Casos resueltos category"


def _strip_html(s):
    return html.unescape(re.sub(r"<[^>]+>", " ", s or "")).strip()


def parse_chile_posts(posts):
    records = []
    for p in posts:
        summary = _strip_html((p.get("excerpt") or {}).get("rendered")) or \
            _strip_html((p.get("content") or {}).get("rendered"))
        records.append(_record(
            "chile", p["id"],
            _strip_html((p.get("title") or {}).get("rendered")),
            summary=re.sub(r"\s+", " ", summary)[:2000] or None,
            record_date=(p.get("date") or "")[:10] or None,
            classification="Casos resueltos",
            agency="SEFAA / DGAC",
            source_url=p.get("link"),
            provenance=SEFAA_PROVENANCE))
    return records


def fetch_chile():
    posts, page, total_pages, total = [], 1, None, None
    while total_pages is None or page <= total_pages:
        url = f"{SEFAA_API}?categories=12&per_page=100&page={page}"
        status, headers, body = http_get(url, timeout=60)
        if status != 200:
            raise RuntimeError(f"SEFAA REST HTTP {status} (page {page})")
        if total_pages is None:
            total_pages = int(headers.get("x-wp-totalpages", "1"))
            total = int(headers.get("x-wp-total", "0"))
        posts.extend(json.loads(body))
        page += 1
    if total and len(posts) < total:
        raise ValueError(f"SEFAA fetched {len(posts)} of {total} posts")
    return parse_chile_posts(posts)


# ------------------------------------------------------------- catalog ---

def load_catalog(path=CATALOG_PATH):
    with open(path, encoding="utf-8") as f:
        seed = json.load(f)["records"]
    by_country = {}
    for r in seed:
        by_country.setdefault(r["country"], []).append(
            {k: r.get(k) for k in RECORD_FIELDS})
    return by_country


def fetch_catalog(country, check_links=True, delay=1.0):
    """Seed records + official-link health check. Returns (records, errors).
    401/403/429 = bot wall (e.g. Dibrarq CAPTCHA), reported as blocked,
    not dead — otherwise Brazil would fail every week forever. A timeout /
    network error from the runner is likewise a warning, not proof of rot
    (Dibrarq + LAC time out from GitHub runners while serving fine to
    browsers, measured 2026-12-16 first live run); only a confirmed
    HTTP >= 400 fails the run."""
    records = load_catalog().get(country, [])
    if not records:
        raise ValueError(f"no catalog seed records for {country}")
    errors = []
    if check_links:
        # One check per distinct page: Brazil's five tranche records are
        # #anchors on one portal URL, Canada has two records on one LAC URL.
        urls = sorted({r["source_url"].split("#")[0] for r in records})
        for url in urls:
            try:
                status = http_status(url)
            except Exception as e:
                print(f"  [unreachable from runner, warning only] {url} "
                      f"({type(e).__name__}: {e})")
            else:
                if status in (401, 403, 429):
                    print(f"  [blocked HTTP {status}, bot wall?] {url}")
                elif status >= 400:
                    errors.append(f"dead link {url} (HTTP {status})")
            time.sleep(delay)
    return records, errors


# ------------------------------------------------------------ D1 write ---

def content_hash(records):
    canon = [{k: r.get(k) for k in RECORD_FIELDS}
             for r in sorted(records, key=lambda r: r["external_id"])]
    blob = json.dumps(canon, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _sources_sql(country, now, count, hash_, last_changed, error):
    meta = COUNTRIES[country]
    vals = ",".join(sql_q(v) for v in (
        country, meta["official_url"], CADENCE, meta["status"], count,
        hash_, now, last_changed, error))
    return ("INSERT INTO country_sources(country,official_url,cadence,status,"
            "record_count,content_hash,last_checked,last_changed,last_error) "
            f"VALUES({vals}) ON CONFLICT(country) DO UPDATE SET "
            "official_url=excluded.official_url,cadence=excluded.cadence,"
            "status=excluded.status,record_count=excluded.record_count,"
            "content_hash=excluded.content_hash,"
            "last_checked=excluded.last_checked,"
            "last_changed=excluded.last_changed,"
            "last_error=excluded.last_error;")


def build_country_sql(country, records, now, prev, error=None):
    """Upserts + (full-corpus only) vanished-row delete + sources row.
    Statements are byte-budgeted: D1 caps one statement at 100,000 bytes."""
    hash_ = content_hash(records)
    changed = not prev or prev.get("content_hash") != hash_
    last_changed = now if changed else prev.get("last_changed")
    cols = ",".join(RECORD_FIELDS + ("fetched_at",))
    lines, batch, size = [], [], 0
    for r in records:
        row = "(" + ",".join(sql_q(r.get(k)) for k in RECORD_FIELDS) + \
              f",{sql_q(now)})"
        if batch and size + len(row.encode()) > 60_000:
            lines.append(f"INSERT OR REPLACE INTO country_records({cols}) "
                         "VALUES" + ",".join(batch) + ";")
            batch, size = [], 0
        batch.append(row)
        size += len(row.encode())
    if batch:
        lines.append(f"INSERT OR REPLACE INTO country_records({cols}) "
                     "VALUES" + ",".join(batch) + ";")
    if COUNTRIES[country]["kind"] == "full":
        # Everything just upserted carries fetched_at=now; the rest vanished
        # upstream. One statement instead of a 3,400-id NOT IN list.
        lines.append("DELETE FROM country_records WHERE country="
                     f"{sql_q(country)} AND (fetched_at IS NULL OR "
                     f"fetched_at<>{sql_q(now)});")
    lines.append(_sources_sql(country, now, len(records), hash_,
                              last_changed, error))
    return "\n".join(lines) + "\n", hash_, changed


def build_error_sql(country, now, prev, error):
    """Record the failure without touching records or the stored hash."""
    return _sources_sql(country, now,
                        (prev or {}).get("record_count") or 0,
                        (prev or {}).get("content_hash"),
                        (prev or {}).get("last_changed"),
                        error[:2000]) + "\n"


def _apply(sql_text):
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False,
                                     encoding="utf-8") as f:
        f.write(sql_text)
        path = f.name
    try:
        apply_sql(path)
    finally:
        os.unlink(path)


# ----------------------------------------------------------------- CLI ---

FETCHERS = {"geipan": lambda: (fetch_geipan(), []),
            "uk": lambda: (fetch_uk(), []),
            "chile": lambda: (fetch_chile(), [])}


def fetch_country(country):
    if country in FETCHERS:
        return FETCHERS[country]()
    return fetch_catalog(country)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="ingest.countries")
    ap.add_argument("--countries", default=",".join(COUNTRIES),
                    help="comma list (default: all 11)")
    ap.add_argument("--dry-run", action="store_true",
                    help="fetch + report only, write nothing")
    ap.add_argument("--live", action="store_true",
                    help="write D1 (the default, like ingest itself)")
    args = ap.parse_args(argv)
    countries = [c.strip() for c in args.countries.split(",") if c.strip()]
    unknown = [c for c in countries if c not in COUNTRIES]
    if unknown:
        ap.error(f"unknown countries: {unknown} (have {sorted(COUNTRIES)})")
    live = not args.dry_run
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    prev = {}
    if live:
        # Fails loudly if migration 0055 has not landed — correct: writing
        # into a missing table would half-apply per country.
        prev = {r["country"]: r
                for r in _d1_json("SELECT * FROM country_sources")}

    failed = []
    for country in countries:
        try:
            records, errors = fetch_country(country)
        except Exception as e:
            print(f"[{country}] FETCH FAILED: {type(e).__name__}: {e}")
            failed.append(country)
            if live:
                try:
                    _apply(build_error_sql(country, now, prev.get(country),
                                           f"{type(e).__name__}: {e}"))
                except Exception as db_e:
                    print(f"[{country}] could not record last_error: {db_e}")
            continue
        hash_ = content_hash(records)
        print(f"[{country}] {len(records)} records hash={hash_[:12]} "
              f"status={COUNTRIES[country]['status']}")
        for r in records[:3]:
            print(f"  - {r['record_date'] or '?'} {r['title']}")
        for err in errors:
            print(f"  ERROR {err}")
        if errors:
            failed.append(country)
        if live:
            sql, _, changed = build_country_sql(
                country, records, now, prev.get(country),
                error="; ".join(errors)[:2000] or None)
            _apply(sql)
            print(f"[{country}] D1 written ({'changed' if changed else 'unchanged'})")
    if failed:
        print(f"FAILED countries: {','.join(failed)}")
        return 1
    print("all countries ok" + (" (dry-run, nothing written)"
                                if not live else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
