#!/usr/bin/env python3
"""Checks for scripts/botwatch.py (run: python3 scripts/test_botwatch.py; pytest also collects it).

Each check fails if its seam breaks: GraphQL parsing, IP privacy folding,
the evidence thresholds, the spike baseline, and the failed-read exit code.
"""
import datetime as dt
import importlib.util
import json
import pathlib
import tempfile

spec = importlib.util.spec_from_file_location("botwatch", pathlib.Path(__file__).with_name("botwatch.py"))
bw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bw)


def resp(rows):
    return {"data": {"viewer": {"zones": [{"httpRequestsAdaptiveGroups": rows}]}}}


def fake_fetch(sections):
    """A Cloudflare stand-in: answers each section's query from `sections`."""
    def fetch(token, query):
        for name, frag in bw.QUERIES.items():
            if frag in query:
                v = sections[name]
                return v if isinstance(v, dict) and ("errors" in v or "data" in v) else resp(v)
        raise AssertionError("unexpected query " + query)
    return fetch


SCRAPE_DAY = {
    "total": [{"dimensions": {"date": "2026-12-01"}, "count": 30000}],
    "ips": [
        {"dimensions": {"clientIP": "203.0.113.7", "clientCountryName": "XX"}, "count": 6000},
        {"dimensions": {"clientIP": "203.0.113.9", "clientCountryName": "XX"}, "count": 3000},
        {"dimensions": {"clientIP": "198.51.100.1", "clientCountryName": "HK"}, "count": 50},
    ],
    "ip_status": [
        {"dimensions": {"clientIP": "203.0.113.7", "edgeResponseStatus": 404}, "count": 5000},
        {"dimensions": {"clientIP": "203.0.113.7", "edgeResponseStatus": 200}, "count": 1000},
        {"dimensions": {"clientIP": "198.51.100.1", "edgeResponseStatus": 404}, "count": 3},
    ],
    "paths": [
        {"dimensions": {"clientRequestPath": "/"}, "count": 9000},
        {"dimensions": {"clientRequestPath": "/.env"}, "count": 150},
        {"dimensions": {"clientRequestPath": "/wp-login.php"}, "count": 90},
        {"dimensions": {"clientRequestPath": "/.well-known/security.txt"}, "count": 40},
    ],
    "agents": [
        {"dimensions": {"userAgent": "python-requests/2.31"}, "count": 8000},
        {"dimensions": {"userAgent": "Mozilla/5.0 (compatible; Googlebot/2.1)"}, "count": 9000},
        {"dimensions": {"userAgent": "Mozilla/5.0 (Macintosh) Safari/605"}, "count": 9000},
    ],
    "blank_ua": [],
}
NOW = dt.datetime(2026, 12, 1, 4, 30)


def test_ip_range_never_keeps_a_raw_ip():
    assert bw.ip_range("203.0.113.7") == "203.0.113.0/24"
    assert bw.ip_range("2001:db8:abcd:12::1") == "2001:db8:abcd::/48"
    assert bw.ip_range("not-an-ip") == "unknown"
    rec = bw.collect("t", NOW, fetch=fake_fetch(SCRAPE_DAY))
    blob = json.dumps(rec)
    for raw in ("203.0.113.7", "203.0.113.9", "198.51.100.1"):
        assert raw not in blob, "raw IP %s leaked into the stored record" % raw


def test_groups_of_raises_on_cloudflare_errors():
    for bad in ({"errors": [{"message": "unknown field clientIP"}]}, {"data": {"viewer": {"zones": []}}}, {}, None):
        try:
            bw.groups_of(bad)
        except ValueError:
            continue
        raise AssertionError("groups_of accepted %r" % (bad,))
    assert bw.groups_of(resp([{"count": 1}])) == [{"count": 1}]


def test_ips_query_has_no_field_the_free_plan_refuses():
    for refused in ("clientASNDescription", "clientAsn"):
        assert refused not in bw.QUERIES["ips"], refused


def test_query_window_and_section():
    q = bw.build_query("Z", "paths", "2026-11-30T04:00:00Z", "2026-12-01T04:00:00Z")
    assert 'zoneTag: "Z"' in q and "clientRequestPath" in q
    assert 'datetime_geq: "2026-11-30T04:00:00Z"' in q and 'datetime_lt: "2026-12-01T04:00:00Z"' in q


def test_scrape_day_raises_each_finding_with_a_rule():
    rec = bw.collect("t", NOW, fetch=fake_fetch(SCRAPE_DAY))
    assert rec["errors"] == {} and rec["total"] == 30000
    assert rec["window"] == {"start": "2026-11-30T04:00:00Z", "end": "2026-12-01T04:00:00Z"}
    top = rec["top_ranges"][0]
    assert top["range"] == "203.0.113.0/24" and top["requests"] == 9000 and top["ips"] == 2 and top["status_404"] == 5000
    assert rec["scanner_requests"] == 240, ".env + wp-login.php; security.txt is not a scan"
    kinds = {f["kind"]: f for f in bw.assess(rec, [10000, 11000, 9000])}
    assert set(kinds) == {"range_share", "range_404", "scanner_paths", "ua_share", "spike"}, kinds.keys()
    assert kinds["range_share"]["rule"]["expression"] == "(ip.src in {203.0.113.0/24})"
    assert ".env" in kinds["scanner_paths"]["rule"]["expression"]
    assert kinds["ua_share"]["ua"] == "python-requests/2.31"
    assert kinds["spike"]["rule"] is None


def test_known_networks_are_reported_never_ruled():
    """The 2026-12-01 live case: Cloudflare's own range sent 26% with a blank UA
    (Worker subrequests) and Google crawlers drew 404s. Neither may become a rule."""
    day = dict(SCRAPE_DAY)
    day["ips"] = [
        {"dimensions": {"clientIP": "2a06:98c0:3600::103", "clientCountryName": "US"}, "count": 11000},
        {"dimensions": {"clientIP": "192.178.4.20", "clientCountryName": "US"}, "count": 400},
        {"dimensions": {"clientIP": "203.0.113.7", "clientCountryName": "XX"}, "count": 400},
    ]
    day["ip_status"] = [
        {"dimensions": {"clientIP": "192.178.4.20", "edgeResponseStatus": 404}, "count": 390},
        {"dimensions": {"clientIP": "203.0.113.7", "edgeResponseStatus": 404}, "count": 390},
    ]
    day["agents"] = [{"dimensions": {"userAgent": ""}, "count": 11200}]
    day["blank_ua"] = [{"dimensions": {"clientIP": "2a06:98c0:3600::103"}, "count": 11000},
                       {"dimensions": {"clientIP": "203.0.113.7"}, "count": 200}]
    rec = bw.collect("t", NOW, fetch=fake_fetch(day))
    assert rec["errors"] == {}
    known = {e["range"]: e["known"] for e in rec["top_ranges"]}
    assert known["2a06:98c0:3600::/48"] == "Cloudflare" and known["192.178.4.0/24"] == "Google crawler"
    assert known["203.0.113.0/24"] is None
    assert rec["blank_ua"] == {"requests": 11200, "from_known": 11000}
    found = bw.assess(rec, [])
    ranges = [f["range"] for f in found if f["kind"].startswith("range")]
    assert ranges == ["203.0.113.0/24"], "only the unknown prober is a candidate: %r" % ranges
    assert not [f for f in found if f["kind"] == "ua_share"], "blank UA from Cloudflare is not a scraper"
    # the same blank-UA volume from an unknown network IS a finding, and its rule spares Cloudflare
    day["blank_ua"] = [{"dimensions": {"clientIP": "203.0.113.7"}, "count": 11200}]
    f = [f for f in bw.assess(bw.collect("t", NOW, fetch=fake_fetch(day)), []) if f["kind"] == "ua_share"]
    assert len(f) == 1 and "2a06:98c0::/29" in f[0]["rule"]["expression"]


def test_blank_ua_query_filters_on_empty_agent():
    q = bw.build_query("Z", "blank_ua", "a", "b")
    assert 'userAgent: ""' in q and "clientIP" in q
    assert 'userAgent: ""' not in bw.build_query("Z", "agents", "a", "b")


def test_quiet_day_has_no_findings():
    quiet = dict(SCRAPE_DAY)
    quiet["ips"] = [{"dimensions": {"clientIP": "10.0.%d.1" % i,
                                    "clientCountryName": "US"}, "count": 300}
                    for i in range(100)]
    quiet["ip_status"] = []
    quiet["paths"] = [{"dimensions": {"clientRequestPath": "/"}, "count": 30000}]
    quiet["agents"] = [{"dimensions": {"userAgent": "Mozilla/5.0 Googlebot/2.1"}, "count": 20000},
                       {"dimensions": {"userAgent": "Mozilla/5.0 Safari"}, "count": 10000}]
    rec = bw.collect("t", NOW, fetch=fake_fetch(quiet))
    assert bw.assess(rec, [29000, 31000, 30000]) == []


def test_spike_needs_a_baseline():
    rec = bw.collect("t", NOW, fetch=fake_fetch(SCRAPE_DAY))
    assert "spike" not in {f["kind"] for f in bw.assess(rec, [100, 100])}, "two days is not a baseline"


def test_history_skips_failed_days():
    lines = [json.dumps({"total": 10}), json.dumps({"total": None, "errors": {"ips": "x"}}),
             "not json", json.dumps({"total": 20, "errors": {}})]
    assert bw.history_totals(lines) == [10, 20]


def test_failed_read_is_loud_not_a_quiet_day():
    broken = dict(SCRAPE_DAY, total={"errors": [{"message": "Authentication error"}]})
    rec = bw.collect("t", NOW, fetch=fake_fetch(broken))
    assert rec["total"] is None and "Authentication error" in rec["errors"]["total"]
    rec["findings"] = []
    assert "Cloudflare read failed" in bw.summary_md(rec)
    # main(): no token -> exit 1, nothing appended
    with tempfile.TemporaryDirectory() as d:
        out = pathlib.Path(d, "bw.jsonl")
        import os
        old = os.environ.pop("CLOUDFLARE_API_TOKEN", None)
        try:
            assert bw.main(["--out", str(out)]) == 1 and not out.exists()
            # token set but Cloudflare refuses: exit 1, and the failure IS recorded
            os.environ["CLOUDFLARE_API_TOKEN"] = "t"
            assert bw.main(["--out", str(out)], fetch=fake_fetch(broken)) == 1
            assert json.loads(out.read_text())["errors"]["total"]
            out.unlink()
            assert bw.main(["--out", str(out), "--history", str(out)], fetch=fake_fetch(SCRAPE_DAY)) == 0
            assert json.loads(out.read_text())["total"] == 30000
        finally:
            os.environ.pop("CLOUDFLARE_API_TOKEN", None)
            if old is not None:
                os.environ["CLOUDFLARE_API_TOKEN"] = old


def test_good_bots_and_browsers_are_not_automation():
    assert not bw.is_automation_ua("Mozilla/5.0 (compatible; bingbot/2.0)")
    assert not bw.is_automation_ua("Mozilla/5.0 (iPhone) Safari/604.1")
    assert bw.is_automation_ua("Scrapy/2.11 (+https://scrapy.org)")
    assert bw.is_automation_ua("")


if __name__ == "__main__":
    n = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            fn()
            n += 1
    print("botwatch: %d checks ok" % n)
