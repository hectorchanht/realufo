#!/usr/bin/env python3
"""Read the Cloudflare "Workers Builds: realufo" result for one commit.

Why: the Workers Builds GitHub check only links to the Cloudflare dashboard,
so a red check could not be read machine-way (no dashboard, no local token on
every host). This runs in Actions with the repo's CLOUDFLARE_API_TOKEN, waits
for the commit's Workers Builds check, then records the build, its trigger
config and the log tail as one JSON line (the workflow appends it to the
ops/metrics branch, cf-builds.jsonl). Stdlib only. Never prints the token.

Usage: python3 cf_builds_watch.py --sha <sha> --out <file> [--wait 900]
Env:   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GITHUB_TOKEN, GITHUB_REPOSITORY
Exit:  0 = recorded (whatever the build's own conclusion),
       1 = could not record (API error / no check) - a broken watcher is loud.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

CHECK_PREFIX = "Workers Builds:"
UUID_RE = re.compile(r"/builds/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})")
# Anything credential-shaped: long opaque runs, bearer headers, key=value secrets.
SECRETISH_RE = re.compile(
    r"(?i)(bearer\s+)[A-Za-z0-9._-]{16,}"
    r"|\b(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{40,}\b"
)
SENSITIVE_KEY_RE = re.compile(r"(?i)token|secret|password|passwd|credential|api_?key|authorization")
ERROR_RE = re.compile(r"(?i)\berr(or|_)|\bfail(ed|ure)?\b|\bfatal\b|exit code|cannot|not found|unsupported|✘")
TAIL = 80


HEX_RE = re.compile(r"[0-9a-f]+")


def _mask(m):
    if m.group(1) is None and HEX_RE.fullmatch(m.group(0)):
        return m.group(0)  # lowercase hex = git SHA / content hash, not a credential
    return (m.group(1) or "") + "***"


def redact_text(s):
    return SECRETISH_RE.sub(_mask, s)


def redact(obj, key=""):
    """Deep-copy obj with sensitive keys blanked and credential-shaped strings masked."""
    if isinstance(obj, dict):
        return {k: redact(v, k) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redact(v, key) for v in obj]
    if isinstance(obj, str):
        if key and SENSITIVE_KEY_RE.search(key):
            return "***"
        return redact_text(obj)
    return obj


def build_uuid(details_url):
    m = UUID_RE.search(details_url or "")
    return m.group(1) if m else None


def log_lines(payload):
    """CF build logs: result.lines is [[ts, text], ...] (or plain strings)."""
    res = (payload or {}).get("result") or {}
    out = []
    for item in res.get("lines") or []:
        if isinstance(item, (list, tuple)):
            out.append(str(item[-1]))
        else:
            out.append(str(item))
    return out


def summarize_log(lines):
    clean = [redact_text(l.rstrip()) for l in lines]
    errs = [l for l in clean if ERROR_RE.search(l)]
    return {"lines": len(clean), "error_lines": errs[-40:], "tail": clean[-TAIL:]}


def http_json(url, headers):
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(body)
        except ValueError:
            return e.code, {"raw": body[:500]}


def find_check(sha, repo, gh_token, wait_s):
    """Wait until the commit's Workers Builds check completes; return it (or the last seen)."""
    url = f"https://api.github.com/repos/{repo}/commits/{sha}/check-runs?per_page=100"
    hdr = {"Accept": "application/vnd.github+json", "Authorization": f"Bearer {gh_token}",
           "User-Agent": "realufo-cf-builds-watch"}
    deadline = time.time() + wait_s
    last = None
    while True:
        status, data = http_json(url, hdr)
        if status == 200:
            runs = [r for r in data.get("check_runs", []) if r.get("name", "").startswith(CHECK_PREFIX)]
            if runs:
                last = max(runs, key=lambda r: r.get("started_at") or "")
                if last.get("status") == "completed":
                    return last
        if time.time() >= deadline:
            return last
        time.sleep(30)


def history(repo, gh_token, n=40):
    """Workers Builds conclusion for the last n main commits (oldest first): when did red start?"""
    hdr = {"Accept": "application/vnd.github+json", "Authorization": f"Bearer {gh_token}",
           "User-Agent": "realufo-cf-builds-watch"}
    st, commits = http_json(f"https://api.github.com/repos/{repo}/commits?sha=main&per_page={n}", hdr)
    if st != 200:
        return [{"error": st}]
    rows = []
    for c in commits:
        st, data = http_json(f"https://api.github.com/repos/{repo}/commits/{c['sha']}/check-runs?per_page=100", hdr)
        runs = [r for r in (data.get("check_runs") or []) if r.get("name", "").startswith(CHECK_PREFIX)] if st == 200 else []
        rows.append({"sha": c["sha"][:7], "date": c["commit"]["committer"]["date"],
                     "wb": [(r.get("conclusion"), build_uuid(r.get("details_url")),
                                            r.get("started_at"), r.get("completed_at")) for r in runs]})
    return rows[::-1]


def cf_get(path, acct, token):
    url = "https://api.cloudflare.com/client/v4/accounts/" + acct + path
    return http_json(url, {"Authorization": f"Bearer {token}", "User-Agent": "realufo-cf-builds-watch"})


def fetch_logs(uuid, acct, token, pages=20):
    lines, cursor, errors = [], None, []
    for _ in range(pages):
        q = f"?cursor={cursor}" if cursor else ""
        status, data = cf_get(f"/builds/builds/{uuid}/logs{q}", acct, token)
        if status != 200 or not data.get("success", True):
            errors.append({"path": "logs", "status": status, "errors": redact(data.get("errors", data))})
            break
        lines += log_lines(data)
        res = data.get("result") or {}
        cursor = res.get("cursor")
        if not cursor or not res.get("truncated", False):
            break
    return lines, errors


def record_for(uuid, acct, token):
    rec = {"build_uuid": uuid, "api_errors": []}
    status, data = cf_get(f"/builds/builds/{uuid}", acct, token)
    if status == 200:
        rec["build"] = redact(data.get("result"))
    else:
        rec["api_errors"].append({"path": "build", "status": status, "errors": redact(data.get("errors", data))})
    trig = ((rec.get("build") or {}).get("trigger") or {})
    script = trig.get("external_script_id")
    if script:
        status, data = cf_get(f"/builds/workers/{script}/triggers", acct, token)
        if status == 200:
            rec["triggers"] = redact(data.get("result"))
        else:
            rec["api_errors"].append({"path": "triggers", "status": status, "errors": redact(data.get("errors", data))})
    lines, errs = fetch_logs(uuid, acct, token)
    rec["api_errors"] += errs
    rec["log"] = summarize_log(lines)
    return rec


AUTH_STATUSES = (401, 403)


def verdict(out):
    """ok = a build was found and every CF error is a known scope gap (401/403).
    Returns (ok, auth_gaps). Any other error (5xx, 404, no check) fails the job."""
    errs = [e for b in out.get("builds", []) for e in b.get("api_errors", [])]
    gaps = [e for e in errs if e.get("status") in AUTH_STATUSES]
    return bool(out.get("builds")) and len(gaps) == len(errs), gaps


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--sha", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--wait", type=int, default=900)
    ap.add_argument("--history", type=int, default=0, help="also record the last N main commits' check conclusions")
    ap.add_argument("--extra-builds", default="", help="comma-separated build UUIDs to record as well")
    a = ap.parse_args(argv)
    acct, token = os.environ["CLOUDFLARE_ACCOUNT_ID"], os.environ["CLOUDFLARE_API_TOKEN"]
    out = {"sha": a.sha, "collected_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
           "check": None, "builds": []}
    check = find_check(a.sha, os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"], a.wait)
    uuids = []
    if check:
        out["check"] = {k: check.get(k) for k in ("name", "status", "conclusion", "details_url", "completed_at")}
        u = build_uuid(check.get("details_url"))
        if u:
            uuids.append(u)
    uuids += [u.strip() for u in a.extra_builds.split(",") if u.strip() and u.strip() not in uuids]
    for u in uuids:
        out["builds"].append(record_for(u, acct, token))
    if a.history:
        out["history"] = history(os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"], a.history)
    with open(a.out, "w") as fh:
        json.dump(out, fh, ensure_ascii=False)
    print(json.dumps(out, ensure_ascii=False, indent=1)[:20000])
    ok, auth_gaps = verdict(out)
    for g in auth_gaps:
        # Known gap, not a broken watcher: the repo token lacks the Workers Builds read scope.
        print(f"::warning::cf-builds-watch: CF {g['path']} API {g['status']} - CLOUDFLARE_API_TOKEN lacks Workers Builds read; log not recorded")
    if not ok:
        print("cf-builds-watch: could not record the Workers Builds result (see api_errors / missing check)", file=sys.stderr)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
