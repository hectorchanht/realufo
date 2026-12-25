#!/usr/bin/env python3
"""Read-only: which db/migrations files live D1 has applied, and which are pending.

Workers Builds deploys the worker on push but never applies migrations
(realufo-deploy.yml / `pnpm run deploy` do), so a migration can sit unapplied
unseen. cf-builds-watch.yml runs QUERY through wrangler and merges the result
into its record on the ops/metrics branch, under "d1".

  d1_migrations_watch.py --print-query
  d1_migrations_watch.py --wrangler-json OUT.json --migrations DIR --record REC.json
"""
import argparse
import json
import os
import sys

# SELECT only. users.deleted_at is the soft-delete column of migration 0056.
QUERY = ("SELECT 'migration' AS kind, name FROM d1_migrations "
         "UNION ALL SELECT 'users_column', name FROM pragma_table_info('users')")


def summarize(payload, files):
    """payload: `wrangler d1 execute --json` output; files: names in db/migrations."""
    rows = [r for res in payload for r in res["results"]]
    applied = {r["name"] for r in rows if r["kind"] == "migration"}
    columns = [r["name"] for r in rows if r["kind"] == "users_column"]
    if not applied or not columns:
        raise ValueError("no applied migrations or no users table in the D1 answer")
    want = sorted(f for f in files if f.endswith(".sql"))
    if not want:
        raise ValueError("no migration files checked out")
    return {"applied": len(applied), "latest_applied": max(applied),
            "pending": [f for f in want if f not in applied], "users_columns": columns}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--print-query", action="store_true")
    ap.add_argument("--wrangler-json")
    ap.add_argument("--migrations")
    ap.add_argument("--record")
    a = ap.parse_args()
    if a.print_query:
        print(QUERY)
        return 0
    try:
        with open(a.wrangler_json) as f:
            d1 = summarize(json.load(f), os.listdir(a.migrations))
    except Exception as e:  # recorded and warned about, never read as "all applied"
        d1 = {"error": f"{type(e).__name__}: {e}"[:300]}
    if d1.get("error") or d1["pending"]:
        print(f"::warning::live D1 migrations: {d1.get('error') or 'pending ' + ', '.join(d1['pending'])}")
    print(json.dumps(d1))
    with open(a.record) as f:
        rec = json.load(f)
    rec["d1"] = d1
    with open(a.record, "w") as f:
        json.dump(rec, f, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
