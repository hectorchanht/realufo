"""Re-mirror files whose official copy changed after we mirrored it.

    python -m ingest.resync                   # today's slice + the queue, live
    python -m ingest.resync --dry-run         # report drift, write nothing
    python -m ingest.resync --only 24-F-1426  # just the records whose R2 key contains this

`ingest` mirrors a file once (new URLs only). Agencies re-publish files under the
same URL (AARO re-issued FOIA 24-F-1426 in 2026 with a re-OCR and one more name
redacted), and the R2 copy then silently keeps the old bytes. This pass compares
the official file (record source_url) with the R2 copy byte for byte (sha256) and
re-mirrors on a difference.

Cost bound: a HEAD size check is not usable (aaro.mil answers HEAD with 403 while
GET works), so every check is a whole-file read of both copies. Like a ZFS scrub,
each daily run checks a rotating slice (--per-run, ordered by R2 key, offset by
day), so every file is re-read every ceil(N / per-run) days, plus every key listed
in data/resync-queue.txt (drift already found by the fidelity eval) on every run.

A re-mirrored PDF also requeues everything derived from its old bytes (requeue_sql):
the record_ocr marker (ocr re-reads the new file), the record_text row (fulltext +
summaries rebuild it; ocr alone keeps it when no page needed OCR), text_index (Ask
vectors) and record_tldr (an old TL;DR can quote what the agency has since redacted;
none is better than a stale one). Same requeue as .github/workflows/reindex.yml.

Safety gate before any write: the official bytes must be a real file of the
record's kind (magic bytes, not an HTML error page) and at least MIN_BYTES long.
Unreadable sources are counted and printed, never written; a failed write exits 1.
"""
import argparse, datetime, hashlib, os, posixpath, re, sys, tempfile
from . import d1, fetch, r2
from .sources import snapshot

HERE = os.path.dirname(__file__)
DATA = os.path.join(HERE, "data")
QUEUE = os.path.join(DATA, "resync-queue.txt")
# snapshot-backed archives (nara comes from its live Catalog API, wargov from war.gov CSVs)
ARCHIVES = ["aaro", "nasa", "congress", "dod", "canada", "nz", "spain"]
FILE_URL = re.compile(r"\.(pdf|jpe?g|png|gif)(\?|$)", re.I)
MIN_BYTES = 1024
MAGIC = {"pdf": [b"%PDF-"], "image": [b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"GIF87a", b"GIF89a"]}


def targets(data_dir=DATA, archives=ARCHIVES):
    """Every snapshot record whose official source is itself a file, ordered by R2 key."""
    out, seen = [], set()
    for slug in archives:
        for c in snapshot.candidates(slug, data_dir, set()):
            if FILE_URL.search(c._source or "") and c.kind in MAGIC and c.r2_key not in seen:
                seen.add(c.r2_key)
                out.append(c)
    return sorted(out, key=lambda c: c.r2_key)


def read_queue(path=QUEUE):
    if not os.path.exists(path):
        return []
    return [l.strip() for l in open(path) if l.strip() and not l.lstrip().startswith("#")]


def pick(all_targets, per_run, day, queue=(), only=None):
    """Today's rotating slice plus queued keys; --only replaces both."""
    if only:
        return [c for c in all_targets if only in c.r2_key]
    n = len(all_targets)
    if not n:
        return []
    start = (day * per_run) % n
    chosen = [all_targets[(start + i) % n] for i in range(min(per_run, n))]
    keys = {c.r2_key for c in chosen}
    for c in all_targets:
        if c.r2_key in queue and c.r2_key not in keys:
            chosen.append(c); keys.add(c.r2_key)
    return chosen


def is_real_file(blob: bytes, kind: str) -> bool:
    return len(blob) >= MIN_BYTES and any(blob.startswith(m) for m in MAGIC.get(kind, []))


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def requeue_sql(cdn_url):
    ids = f"(SELECT record_id FROM assets WHERE role='full' AND cdn_url={d1.sql_q(cdn_url)})"
    return (f"DELETE FROM record_ocr WHERE record_id IN {ids};\n"
            f"DELETE FROM record_text WHERE record_id IN {ids};\n"
            f"UPDATE text_index SET status='failed' WHERE record_id IN {ids};\n"
            f"DELETE FROM record_tldr WHERE record_id IN {ids};")


def requeue_text(cdn_url):
    d1.execute(requeue_sql(cdn_url))


def check(c, work, dry_run):
    """-> 'same' | 'drift' (dry run) | 'resynced' | 'unreadable' | 'rejected' | 'failed'"""
    base = posixpath.basename(c.r2_key)
    off, mir = os.path.join(work, "official-" + base), os.path.join(work, "mirror-" + base)
    try:
        try:
            fetch.download(c._source, off)
        except Exception:
            return "unreadable"
        with open(off, "rb") as f:
            head = f.read(MIN_BYTES)
        if not is_real_file(head, c.kind):
            return "rejected"
        try:
            r2.get(c.r2_key, mir)
            have = sha256(mir)
        except Exception:
            have = None                      # missing from R2: a re-mirror restores it
        want = sha256(off)
        if have == want:
            return "same"
        print(f"  drift {c.r2_key}: r2 {have} vs official {want}")
        if dry_run:
            return "drift"
        try:
            r2.put(c.r2_key, off, c.mime)
            r2.get(c.r2_key, mir)
            if sha256(mir) != want:
                return "failed"
            if c.kind == "pdf":
                requeue_text(c.cdn_url)
        except Exception as e:
            print(f"  write failed {c.r2_key}: {e}")
            return "failed"
        return "resynced"
    finally:
        for p in (off, mir):
            if os.path.exists(p):
                os.remove(p)


def run(per_run=15, dry_run=False, only=None, day=None, data_dir=DATA, queue_path=QUEUE):
    day = day if day is not None else datetime.date.today().toordinal()
    chosen = pick(targets(data_dir), per_run, day, read_queue(queue_path), only)
    tally = {}
    with tempfile.TemporaryDirectory() as work:
        for c in chosen:
            st = check(c, work, dry_run)
            tally[st] = tally.get(st, 0) + 1
            if st in ("unreadable", "rejected", "failed"):
                print(f"  {st} {c.r2_key} <- {c._source}")
    return tally


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-run", type=int, default=15)
    ap.add_argument("--only", default=None)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    tally = run(a.per_run, a.dry_run, a.only)
    print("resync " + " ".join(f"{k}={v}" for k, v in sorted(tally.items())) if tally else "resync nothing to check")
    sys.exit(1 if tally.get("failed") else 0)


if __name__ == "__main__":
    main()
