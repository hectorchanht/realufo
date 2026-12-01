#!/usr/bin/env python3
"""Bot-behaviour watch for realufo.org: top IP ranges / paths / user agents.

Standing monitor asked for 2026-10-07 (the 2026-10-05 scraping spike was
diagnosed by hand; nothing watched for the next one). Once a day it reads the
last 24h of Cloudflare HTTP analytics for the zone, finds who and what is
driving traffic, and flags a finding only when there is evidence for a rule.
It never changes the zone: each finding carries a ready-to-paste Cloudflare
rule expression, and a person decides whether to add it.

Privacy: the repo is public, so client IPs are never written raw. They are
folded into ranges (IPv4 /24, IPv6 /48) before anything is stored; a range is
also what a WAF rule should target.

Output: one JSON line appended to bot-watch.jsonl on the ops/metrics branch
(beside cf-snapshots.jsonl), plus a Markdown summary for the Actions run.
Exit code: 0 = data read (with or without findings), 1 = Cloudflare could not
be read. A failed read is never written as a quiet day.

Usage:
  CLOUDFLARE_API_TOKEN=... python3 scripts/botwatch.py \
      --history bot-watch.jsonl --out bot-watch.jsonl --summary summary.md
"""
import argparse
import datetime as dt
import ipaddress
import json
import os
import statistics
import sys
import urllib.error
import urllib.request

ZONE_NAME = "realufo.org"
ZONE_ID = "da2ac798d7be9b1e27fdcfa38877c1e8"
GRAPHQL = "https://api.cloudflare.com/client/v4/graphql"

# Paths no realufo.org route serves; requests for them are vulnerability scans.
# (No /admin, /login or graphql here: kept narrow so a rule can never hit a visitor.)
SCANNER_NEEDLES = [".env", ".php", "/wp-", "xmlrpc", ".git/", "phpmyadmin",
                   "cgi-bin", ".aws/", "/vendor/", ".sql", ".bak", "/actuator"]
# Declared crawlers we want (search + link previews). Never flagged by user agent.
GOOD_BOTS = ["googlebot", "bingbot", "applebot", "duckduckbot", "yandexbot",
             "facebookexternalhit", "twitterbot", "slackbot", "discordbot",
             "linkedinbot", "telegrambot", "whatsapp", "google-inspectiontool"]
AUTOMATION_UA = ["bot", "crawl", "spider", "scrap", "python", "curl", "wget",
                 "go-http", "httpclient", "java/", "okhttp", "headless",
                 "axios", "node-fetch", "libwww", "aiohttp", "httpx", "scrapy"]

# Networks a rule must never challenge. The first live run (2026-12-01) showed
# why: the biggest "range" was Cloudflare's own (2a06:98c0::/29, blank UA:
# Worker subrequests), and several 404-heavy ranges were Google/Meta crawlers.
# Findings inside these are reported as known traffic, never as rule candidates.
KNOWN_NETWORKS = [
    ("Cloudflare", ["2a06:98c0::/29", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32",
                    "2405:8100::/32", "2c0f:f248::/32", "2400:cb00::/32", "173.245.48.0/20",
                    "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
                    "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22",
                    "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14",
                    "172.64.0.0/13", "131.0.72.0/22"]),
    ("Google crawler", ["66.249.64.0/19", "192.178.0.0/15", "2001:4860:4801::/48"]),
    ("Meta crawler", ["2a03:2880::/32", "69.63.176.0/20", "69.171.224.0/19", "173.252.64.0/18",
                      "31.13.24.0/21", "66.220.144.0/20"]),
    ("Bing crawler", ["157.55.39.0/24", "207.46.13.0/24", "40.77.167.0/24", "52.167.144.0/24"]),
]
_KNOWN = [(name, ipaddress.ip_network(c)) for name, cs in KNOWN_NETWORKS for c in cs]
CLOUDFLARE_CIDRS = KNOWN_NETWORKS[0][1]

DEFAULTS = {
    "range_share": 0.10,      # one IP range > 10% of all requests ...
    "range_min": 2000,        # ... and at least this many requests
    "range_404_share": 0.5,   # a range whose requests are mostly 404 ...
    "range_404_min": 300,     # ... with at least this many 404s
    "scanner_min": 100,       # scanner-path requests before a block rule is worth it
    "ua_share": 0.15,         # one automation UA > 15% of all requests ...
    "ua_min": 2000,
    "spike_factor": 3.0,      # day total vs median of earlier days
    "spike_min_days": 3,      # need this many earlier days for a baseline
}

QUERIES = {
    # One query per section so a single refused dimension cannot blank the rest.
    # Free plan refuses clientAsn and clientASNDescription for this zone (2026-12-01 runs).
    "total": "dimensions { date } count",
    "ips": "dimensions { clientIP clientCountryName } count",
    "ip_status": "dimensions { clientIP edgeResponseStatus } count",
    "paths": "dimensions { clientRequestPath } count",
    "agents": "dimensions { userAgent } count",
    "blank_ua": "dimensions { clientIP } count",   # requests with no user agent, by IP
}
EXTRA_FILTER = {"blank_ua": 'userAgent: ""'}
LIMITS = {"total": 10, "ips": 500, "ip_status": 1000, "paths": 300, "agents": 100, "blank_ua": 500}


# ---------- pure helpers (tested) ----------

def ip_range(ip):
    """IPv4 -> a.b.c.0/24, IPv6 -> /48. Anything unparsable -> 'unknown'."""
    try:
        addr = ipaddress.ip_address(str(ip).strip())
    except ValueError:
        return "unknown"
    prefix = 24 if addr.version == 4 else 48
    return str(ipaddress.ip_network("%s/%d" % (addr, prefix), strict=False))


def known_network(range_or_ip):
    """Name of the known network an IP or range sits in, else None."""
    try:
        net = ipaddress.ip_network(str(range_or_ip), strict=False)
    except ValueError:
        return None
    for name, known in _KNOWN:
        if net.version == known.version and net.subnet_of(known):
            return name
    return None


def build_query(zone_id, section, start, end):
    extra = (", " + EXTRA_FILTER[section]) if section in EXTRA_FILTER else ""
    return ("{ viewer { zones(filter: {zoneTag: \"%s\"}) { httpRequestsAdaptiveGroups("
            "limit: %d, filter: {datetime_geq: \"%s\", datetime_lt: \"%s\"%s}, "
            "orderBy: [count_DESC]) { %s } } } }"
            % (zone_id, LIMITS[section], start, end, extra, QUERIES[section]))


def groups_of(response):
    """Rows from a GraphQL response, or raise with Cloudflare's own error text."""
    if not isinstance(response, dict):
        raise ValueError("not a GraphQL response")
    if response.get("errors"):
        raise ValueError("graphql: " + "; ".join(
            str(e.get("message", e)) for e in response["errors"])[:400])
    try:
        zones = response["data"]["viewer"]["zones"]
    except (KeyError, TypeError):
        raise ValueError("graphql: no data.viewer.zones")
    if not zones:
        raise ValueError("graphql: zone not visible to this token")
    rows = zones[0].get("httpRequestsAdaptiveGroups")
    if rows is None:
        raise ValueError("graphql: no httpRequestsAdaptiveGroups")
    return rows


def summarise(sections):
    """Raw rows per section -> the stored snapshot (IPs folded into ranges)."""
    total = sum(r["count"] for r in sections.get("total") or [])
    ranges = {}
    for r in sections.get("ips") or []:
        d = r["dimensions"]
        key = ip_range(d.get("clientIP"))
        e = ranges.setdefault(key, {"range": key, "requests": 0, "ips": 0, "status_404": 0,
                                    "country": d.get("clientCountryName")})
        e["requests"] += r["count"]
        e["ips"] += 1
    for r in sections.get("ip_status") or []:
        d = r["dimensions"]
        if int(d.get("edgeResponseStatus") or 0) == 404:
            key = ip_range(d.get("clientIP"))
            if key in ranges:
                ranges[key]["status_404"] += r["count"]
    for e in ranges.values():
        e["known"] = known_network(e["range"])
    top_ranges = sorted(ranges.values(), key=lambda e: -e["requests"])[:25]
    blank = sections.get("blank_ua") or []
    blank_known = sum(r["count"] for r in blank if known_network(r["dimensions"].get("clientIP")))
    paths = [{"path": r["dimensions"]["clientRequestPath"], "requests": r["count"]}
             for r in sections.get("paths") or []]
    scanner = [p for p in paths if is_scanner_path(p["path"])]
    agents = [{"ua": (r["dimensions"].get("userAgent") or "")[:200], "requests": r["count"]}
              for r in sections.get("agents") or []]
    return {
        "total": total,
        "top_ranges": top_ranges,
        "top_paths": paths[:25],
        "scanner_paths": scanner[:25],
        "scanner_requests": sum(p["requests"] for p in scanner),
        "top_agents": agents[:15],
        "blank_ua": {"requests": sum(r["count"] for r in blank), "from_known": blank_known},
    }


def is_scanner_path(path):
    p = str(path or "").lower()
    return any(n in p for n in SCANNER_NEEDLES)


def is_automation_ua(ua):
    u = str(ua or "").lower()
    if not u:
        return True  # an empty user agent is never a browser
    if any(g in u for g in GOOD_BOTS):
        return False
    return any(a in u for a in AUTOMATION_UA)


def assess(snap, history_totals, th=None):
    """Findings with evidence. Each one names the rule it would justify."""
    th = dict(DEFAULTS, **(th or {}))
    total = snap["total"]
    out = []
    for e in snap["top_ranges"]:
        if e.get("known"):
            continue  # reported in the table, never a rule candidate
        share = e["requests"] / total if total else 0
        if e["requests"] >= th["range_min"] and share >= th["range_share"]:
            out.append({
                "kind": "range_share", "range": e["range"],
                "evidence": "%s (%s) sent %d of %d requests (%.0f%%) from %d IPs"
                            % (e["range"], e["country"], e["requests"], total, share * 100, e["ips"]),
                "rule": {"action": "managed_challenge", "expression": "(ip.src in {%s})" % e["range"]},
            })
        if e["status_404"] >= th["range_404_min"] and e["requests"] and e["status_404"] / e["requests"] >= th["range_404_share"]:
            out.append({
                "kind": "range_404", "range": e["range"],
                "evidence": "%s (%s) got %d 404s out of %d requests: probing for pages that do not exist"
                            % (e["range"], e["country"], e["status_404"], e["requests"]),
                "rule": {"action": "managed_challenge", "expression": "(ip.src in {%s})" % e["range"]},
            })
    if snap["scanner_requests"] >= th["scanner_min"]:
        top = ", ".join("%s (%d)" % (p["path"], p["requests"]) for p in snap["scanner_paths"][:5])
        out.append({
            "kind": "scanner_paths",
            "evidence": "%d requests for paths no route serves: %s" % (snap["scanner_requests"], top),
            "rule": {"action": "block", "expression": " or ".join(
                '(lower(http.request.uri.path) contains "%s")' % n for n in SCANNER_NEEDLES)},
        })
    for a in snap["top_agents"]:
        n = a["requests"]
        if a["ua"] == "":
            # Only blank-UA traffic from outside known networks counts (the Worker's own
            # subrequests come from Cloudflare with no UA). Unknown split -> no finding.
            b = snap.get("blank_ua") or {}
            if not b.get("requests"):
                continue
            n = max(0, n - b.get("from_known", 0))
        share = n / total if total else 0
        if a["ua"] == "" and is_automation_ua("") and n >= th["ua_min"] and share >= th["ua_share"]:
            out.append({
                "kind": "ua_share", "ua": "",
                "evidence": "%d of %d requests (%.0f%%) had no user agent and came from outside known networks"
                            % (n, total, share * 100),
                "rule": {"action": "managed_challenge",
                         "expression": '(http.user_agent eq "" and not ip.src in {%s})' % " ".join(CLOUDFLARE_CIDRS)},
            })
            continue
        if is_automation_ua(a["ua"]) and a["requests"] >= th["ua_min"] and share >= th["ua_share"]:
            out.append({
                "kind": "ua_share", "ua": a["ua"],
                "evidence": "automation user agent %r sent %d of %d requests (%.0f%%)"
                            % (a["ua"][:80], a["requests"], total, share * 100),
                "rule": {"action": "managed_challenge",
                         "expression": '(http.user_agent eq "%s")' % a["ua"].replace('"', '\\"')},
            })
    if len(history_totals) >= th["spike_min_days"]:
        base = statistics.median(history_totals)
        if base > 0 and total >= base * th["spike_factor"]:
            out.append({
                "kind": "spike",
                "evidence": "%d requests vs %d median over the last %d days (%.1fx)"
                            % (total, base, len(history_totals), total / base),
                "rule": None,  # a spike says "look"; the other findings say what to rule
            })
    return out


def history_totals(lines, days=14):
    """Totals of earlier successful days from bot-watch.jsonl lines."""
    out = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        if not rec.get("errors") and isinstance(rec.get("total"), int):
            out.append(rec["total"])
    return out[-days:]


def summary_md(rec):
    lines = ["## RealUFO bot watch — %s" % rec["window"]["end"][:10], ""]
    if rec["errors"]:
        lines += ["**Cloudflare read failed** — this is not a quiet day:", ""]
        lines += ["- %s: %s" % (k, v) for k, v in rec["errors"].items()]
        lines.append("")
    lines.append("Requests (24h): **%d**. Findings: **%d**." % (rec.get("total") or 0, len(rec["findings"])))
    for f in rec["findings"]:
        lines += ["", "### %s" % f["kind"], f["evidence"]]
        if f.get("rule"):
            lines += ["", "Proposed rule (%s), not applied:" % f["rule"]["action"], "",
                      "```", f["rule"]["expression"], "```"]
    if rec.get("top_ranges"):
        lines += ["", "| range | requests | 404s | country |", "|---|---|---|---|"]
        for e in rec["top_ranges"][:10]:
            lines.append("| %s | %d | %d | %s |" % (
                e["range"], e["requests"], e["status_404"], (e["country"] or "") + (" — %s" % e["known"] if e.get("known") else "")))
    if rec.get("top_paths"):
        lines += ["", "| path | requests |", "|---|---|"]
        for p in rec["top_paths"][:10]:
            lines.append("| `%s` | %d |" % (p["path"][:80], p["requests"]))
    return "\n".join(lines) + "\n"


# ---------- I/O ----------

def gql(token, query):
    req = urllib.request.Request(
        GRAPHQL, data=json.dumps({"query": query}).encode(), method="POST",
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=60).read())
    except urllib.error.HTTPError as e:
        return {"errors": [{"message": "HTTP %d: %s" % (e.code, e.read().decode()[:300])}]}


def collect(token, now, fetch=gql):
    end = now.replace(minute=0, second=0, microsecond=0)
    start = end - dt.timedelta(hours=24)
    fmt = lambda t: t.strftime("%Y-%m-%dT%H:%M:%SZ")
    sections, errors = {}, {}
    for name in QUERIES:
        try:
            sections[name] = groups_of(fetch(token, build_query(ZONE_ID, name, fmt(start), fmt(end))))
        except Exception as e:  # recorded, and makes the run fail
            errors[name] = str(e)[:400]
    rec = {"zone": ZONE_NAME, "collected_at_utc": fmt(now),
           "window": {"start": fmt(start), "end": fmt(end)}, "errors": errors}
    if "total" in sections:
        rec.update(summarise(sections))
    else:
        rec["total"] = None
    return rec


def main(argv=None, fetch=gql):
    ap = argparse.ArgumentParser()
    ap.add_argument("--history", help="existing bot-watch.jsonl (for the spike baseline)")
    ap.add_argument("--out", required=True, help="jsonl file to append this run to")
    ap.add_argument("--summary", help="write a Markdown summary here")
    a = ap.parse_args(argv)
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    if not token:
        print("CLOUDFLARE_API_TOKEN is not set", file=sys.stderr)
        return 1
    rec = collect(token, dt.datetime.now(dt.timezone.utc).replace(tzinfo=None), fetch=fetch)
    hist = []
    if a.history and os.path.exists(a.history):
        with open(a.history) as fh:
            hist = history_totals(fh.readlines())
    rec["findings"] = assess(rec, hist) if rec.get("total") is not None else []
    with open(a.out, "a") as fh:
        fh.write(json.dumps(rec, sort_keys=True) + "\n")
    md = summary_md(rec)
    if a.summary:
        with open(a.summary, "w") as fh:
            fh.write(md)
    print(md)
    return 1 if rec["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
