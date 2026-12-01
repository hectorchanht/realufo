"""FBI Records Vault "UFO" collection (https://vault.fbi.gov/UFO).

Tier-1 primary source: the FBI's own FOIA library. The collection is 16 PDF parts
(UFO Part 01 … UFO Part 15, then "UFO Part 16 (Final)"), over 1,000 pages, largely
1947–1950s "flying disc" correspondence, reports and memoranda. FBI records are
U.S. government work — public domain.

Checked 2026-10-06 (Hector's request "Add https://vault.fbi.gov/UFO if the data was
good"): the index lists the 16 parts and each part's PDF is served at
<part page>/at_download/file. vault.fbi.gov refuses non-browser TLS clients, so
probing and download go through curl_cffi Chrome impersonation like the rest of the
crawler (fetch.download).

The part list is fixed (the collection is closed: Part 16 is "Final"), so it is
spelled out here rather than scraped. A part already in D1 is not probed again.
If a part that is still needed does not answer with a PDF, candidates() raises:
the ingest summary shows the source as failed instead of quietly adding a subset.
"""
from ..models import Candidate, R2_BASE, MIME
from ..mapping import short_agency

ARCHIVE = "fbi"
ARCHIVE_ROW = {"label": "FBI Records Vault", "flag": "🇺🇸", "accent": "#c9a227", "coord": "Washington, D.C."}

INDEX = "https://vault.fbi.gov/UFO"
PARTS = 16


def part_name(n: int) -> str:
    return f"UFO Part {n:02d}" + (" (Final)" if n == PARTS else "")


def part_url(n: int) -> str:
    """Official download URL of part n (1-based)."""
    return f"{INDEX}/{part_name(n).replace(' ', '%20')}/at_download/file"


def part_id(n: int) -> str:
    return f"FBI-VAULT-UFO-{n:02d}"


def part_title(n: int) -> str:
    final = ", final part" if n == PARTS else ""
    return f"{part_id(n)}, FBI Records Vault, UFO Part {n} of {PARTS}{final}"


SUMMARY = (
    "Part {n} of {total} of the FBI's \"UFO\" file as published in the FBI Records Vault "
    "(vault.fbi.gov/UFO): FBI correspondence, field reports and memoranda on flying-disc "
    "and UFO sightings, largely from 1947 into the 1950s. Released by the FBI under FOIA; "
    "names and some details are redacted."
)


def _probe(url: str) -> bool:
    """True if url answers 200 with a PDF. Streams, so only headers are read."""
    try:
        from curl_cffi import requests
        r = requests.get(url, impersonate="chrome", timeout=60, stream=True)
        try:
            ct = (r.headers.get("content-type") or "").lower()
            return r.status_code == 200 and ("pdf" in ct or "octet-stream" in ct)
        finally:
            r.close()
    except Exception:
        return False


def candidates(taken, probe=_probe):
    out, dead = [], []
    for n in range(1, PARTS + 1):
        rid = part_id(n)
        if rid in taken:
            continue  # already ingested
        url = part_url(n)
        if not probe(url):
            dead.append(part_name(n))
            continue
        r2_key = f"pdfs/{ARCHIVE}/fbi-vault-ufo-part-{n:02d}.pdf"
        c = Candidate(
            id=rid, archive=ARCHIVE,
            agency=short_agency("FBI", ARCHIVE),
            agency_full="Federal Bureau of Investigation",
            title=part_title(n), summary=SUMMARY.format(n=n, total=PARTS),
            incident_date="", location="", doc_date="",
            kind="pdf", redacted=1, virin="",
            r2_key=r2_key, cdn_url=f"{R2_BASE}/{r2_key}", mime=MIME["pdf"], thumb_url="",
        )
        c._origin, c._source = url, url
        taken.add(rid)
        out.append(c)
    if dead:
        raise RuntimeError(f"FBI Vault parts not served as PDF: {', '.join(dead)}")
    return out
