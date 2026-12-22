"""Apply db/fixes/*.sql files newly added by a push (.github/workflows/db-fixes.yml).

    python -m ingest.db_fixes --before <sha>            # check the added files, print the plan
    python -m ingest.db_fixes --before <sha> --apply    # + write them to live D1 and verify

Why: ingest is INSERT OR IGNORE, so an official source's later edit to a record (war.gov
rewrote two blurbs, 2026-12) reaches the live row only through a db/fixes file, and the
Cloudflare secrets live only in GitHub Actions. Adding the file on main is the approval.
Only files ADDED in the push run: an edited or old file is history, never applied again.

Gate before any write: a fix file may hold nothing but `UPDATE records SET <text column>=...
WHERE id = / IN (...)` (comments aside), and it must run on a scratch sqlite. The old values
are printed first (restore point); afterwards every value is read back from D1, and any
difference exits 1. Records whose text changed are requeued for Ask (text_index); --ids-out
names them for the tldr/cards/indexnow steps.
"""
import argparse, os, re, sqlite3, subprocess, sys
from . import d1, textindex

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
COLUMNS = ("title", "summary", "incident_date", "location", "doc_date", "agency", "agency_full")
STR = r"'(?:[^']|'')*'"
TOKEN = re.compile(rf"{STR}|--[^\n]*|;|[^'\-;]+|-")
ASSIGN = rf"(?:{'|'.join(COLUMNS)})\s*=\s*(?:{STR}|NULL)"
UPDATE = re.compile(
    rf"UPDATE\s+records\s+SET\s+{ASSIGN}(?:\s*,\s*{ASSIGN})*\s+WHERE\s+id\s*"
    rf"(?:=\s*{STR}|IN\s*\(\s*{STR}(?:\s*,\s*{STR})*\s*\))", re.I)
SAFE_ID = re.compile(r"[A-Za-z0-9._-]+")


def statements(sql: str) -> list[str]:
    """Split on ';' outside strings, dropping comments."""
    if "".join(TOKEN.findall(sql)) != sql:
        raise ValueError("unterminated string in fix file")
    out, cur = [], ""
    for t in TOKEN.findall(sql):
        if t == ";":
            out.append(cur.strip()); cur = ""
        elif not t.startswith("--"):
            cur += t
    out.append(cur.strip())
    return [s for s in out if s]


def expected(sql: str) -> dict:
    """{(id, column): value} the file leaves behind; ValueError on anything but a plain fix."""
    stmts = statements(sql)
    if not stmts:
        raise ValueError("fix file has no statement")
    db = sqlite3.connect(":memory:")
    db.execute(f"CREATE TABLE records (id TEXT PRIMARY KEY, {', '.join(COLUMNS)})")
    want = {}
    for s in stmts:
        if not UPDATE.fullmatch(s):
            raise ValueError(f"not a plain UPDATE records ... WHERE id: {s[:120]!r}")
        head, where = re.split(r"\bWHERE\s+id\b(?=[^']*'[^']*'(?:[^']*'[^']*')*[^']*$)", s, flags=re.I)[-2:]
        ids = [i[1:-1].replace("''", "'") for i in re.findall(STR, where)]
        cols = [c.lower() for c in re.findall(r"(\w+)\s*=", re.sub(STR, "''", head))]
        for i in ids:
            if not SAFE_ID.fullmatch(i):
                raise ValueError(f"bad record id {i!r}")
            db.execute("INSERT OR IGNORE INTO records(id) VALUES (?)", (i,))
        db.execute(s)
        want.update({(i, c): None for i in ids for c in cols})
    return {(i, c): db.execute(f"SELECT {c} FROM records WHERE id=?", (i,)).fetchone()[0] for i, c in want}


def added_files(before: str) -> list[str]:
    # an unknown "before" (new branch, shallow clone) raises: never guess which files are new
    out = subprocess.run(["git", "diff", "--name-only", "--diff-filter=A", before, "HEAD", "--", "db/fixes"],
                         capture_output=True, text=True, check=True, cwd=ROOT).stdout
    return [os.path.join(ROOT, p) for p in out.splitlines() if p.endswith(".sql")]


def live_values(want: dict) -> dict:
    ids = sorted({i for i, _ in want})
    rows = d1._d1_json(f"SELECT id, {', '.join(COLUMNS)} FROM records WHERE id IN ({','.join(map(d1.sql_q, ids))})")
    by = {r["id"]: r for r in rows}
    missing = [i for i in ids if i not in by]
    if missing:
        raise ValueError(f"no such live record: {missing}")
    return {(i, c): by[i][c] for i, c in want}


def run(paths, apply=False) -> list[str]:
    """-> ids whose live values changed. Every file is checked before the first write."""
    plans = [(p, expected(open(p, encoding="utf-8").read())) for p in paths]
    changed = []
    for path, want in plans:
        old = live_values(want)
        diff = [k for k in want if old[k] != want[k]]
        print(f"{os.path.basename(path)}: {len(want)} values, {len(diff)} differ from live")
        for k in diff:
            print(f"  {k[0]} {k[1]}\n    old: {old[k]!r}\n    new: {want[k]!r}")
        if not (apply and diff):
            continue
        d1.apply_sql(path)
        now = live_values(want)
        bad = [k for k in want if now[k] != want[k]]
        if bad:
            raise RuntimeError(f"{path}: live values differ after apply: {bad}")
        ids = sorted({i for i, _ in diff})
        d1.execute(" ".join(map(textindex.reindex_sql, ids)))
        changed += ids
    return list(dict.fromkeys(changed))


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", required=True)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--ids-out", default=None, help="write the changed ids here, space-separated")
    a = ap.parse_args(argv)
    ids = run(added_files(a.before), a.apply)
    print(f"db-fixes changed={len(ids)} {' '.join(ids)}")
    if a.ids_out:
        with open(a.ids_out, "w") as f:
            f.write(" ".join(ids))


if __name__ == "__main__":
    sys.exit(main())
