#!/usr/bin/env python3
"""Seam tests for cf_builds_watch.py: fail if the watcher stops finding the
build, stops reading CF log lines, or ever writes a credential to the public
ops/metrics branch. Run: python3 -B .github/scripts/test_cf_builds_watch.py
"""
import os
import sys
import types
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf_builds_watch as w  # noqa: E402

TOKEN = "AbCdEfGh1234567890IjKlMnOpQrStUvWxYz_-09"  # 40 chars, CF-token shaped
URL = ("https://dash.cloudflare.com/f1868a071996e836eae6da2b65f37929/workers/services/view/"
       "realufo/production/builds/7a07bbba-a73e-4859-83f7-79039642a9ea")


class BuildUuid(unittest.TestCase):
    def test_from_check_details_url(self):
        self.assertEqual(w.build_uuid(URL), "7a07bbba-a73e-4859-83f7-79039642a9ea")

    def test_missing(self):
        self.assertIsNone(w.build_uuid(None))
        self.assertIsNone(w.build_uuid("https://example.com/x"))


class LogLines(unittest.TestCase):
    def test_pairs_and_strings(self):
        payload = {"result": {"lines": [[1, "Initializing build"], [2, "✘ [ERROR] boom"], "plain"]}}
        self.assertEqual(w.log_lines(payload), ["Initializing build", "✘ [ERROR] boom", "plain"])

    def test_empty(self):
        self.assertEqual(w.log_lines({}), [])
        self.assertEqual(w.log_lines(None), [])

    def test_summary_keeps_errors_and_tail(self):
        lines = [f"step {i}" for i in range(200)] + ["ERR_PNPM_X failed", "Build failed: exit code 1"]
        s = w.summarize_log(lines)
        self.assertEqual(s["lines"], 202)
        self.assertEqual(s["error_lines"], ["ERR_PNPM_X failed", "Build failed: exit code 1"])
        self.assertEqual(len(s["tail"]), w.TAIL)
        self.assertEqual(s["tail"][-1], "Build failed: exit code 1")


class Redaction(unittest.TestCase):
    def test_token_in_text_masked(self):
        out = w.redact_text(f"using token {TOKEN} now")
        self.assertNotIn(TOKEN, out)
        self.assertIn("***", out)

    def test_bearer_masked(self):
        self.assertNotIn("abcdef1234567890XYZ", w.redact_text("Authorization: Bearer abcdef1234567890XYZ"))

    def test_git_sha_kept(self):
        sha = "4308391c" + "0" * 32
        self.assertIn(sha, w.redact_text(f"HEAD is now at {sha}"))

    def test_sensitive_keys_blanked_deep(self):
        obj = {"trigger": {"api_token": "short", "build_command": f"echo {TOKEN}",
                           "env": [{"name": "X", "secret": "v"}]}}
        out = w.redact(obj)
        self.assertEqual(out["trigger"]["api_token"], "***")
        self.assertEqual(out["trigger"]["env"][0]["secret"], "***")
        self.assertNotIn(TOKEN, str(out))
        self.assertEqual(out["trigger"]["env"][0]["name"], "X")

    def test_summary_redacts(self):
        self.assertNotIn(TOKEN, str(w.summarize_log([f"error: bad {TOKEN}"])))


class Verdict(unittest.TestCase):
    def test_no_check_fails(self):
        self.assertFalse(w.verdict({"builds": []})[0])

    def test_clean_ok(self):
        self.assertEqual(w.verdict({"builds": [{"api_errors": []}]}), (True, []))

    def test_scope_gap_warns_not_fails(self):
        ok, gaps = w.verdict({"builds": [{"api_errors": [{"path": "logs", "status": 401}]}]})
        self.assertTrue(ok)
        self.assertEqual(len(gaps), 1)

    def test_server_error_fails(self):
        self.assertFalse(w.verdict({"builds": [{"api_errors": [{"path": "logs", "status": 500}]}]})[0])


def run(uuid, conclusion, start, end, status="completed", rid=1):
    return {"name": "Workers Builds: realufo", "id": rid, "status": status, "conclusion": conclusion,
            "started_at": start, "completed_at": end, "details_url": URL.rsplit("/", 1)[0] + "/" + uuid}


RED, GREEN = "aa796865-1035-4a35-a3a6-10f4d564e668", "c13c0bfb-1090-4dd1-875d-f174654ffd00"


class EveryBuild(unittest.TestCase):
    """Seen on 0acb191: one push, two builds under one check name, one red and one green."""
    RUNS = [run(RED, None, "T06:44:30", None, "queued"), run(GREEN, None, "T06:44:30", None, "queued"),
            run(RED, "failure", "T06:44:38", "T06:44:55"), run(GREEN, "success", "T06:44:38", "T06:45:20"),
            {"name": "dawn-gate", "status": "completed", "conclusion": "failure"}]

    def test_both_builds_kept_once(self):
        for runs in (self.RUNS, self.RUNS[::-1]):
            self.assertEqual([r["conclusion"] for r in w.per_build(runs)], ["failure", "success"])

    def test_red_is_not_hidden_by_green(self):
        self.assertEqual(w.overall(w.per_build(self.RUNS))["conclusion"], "failure")

    def test_none_and_green(self):
        self.assertIsNone(w.overall([]))
        self.assertEqual(w.overall(w.per_build(self.RUNS[3:]))["conclusion"], "success")

    def test_waits_for_a_late_second_build(self):
        first, both = self.RUNS[2:3], self.RUNS[2:4]
        clock, urls = [0.0], []
        def fake_http(url, headers):
            urls.append(url)
            return 200, {"check_runs": first if clock[0] < 30 else both}
        saved = w.http_json, w.time
        w.http_json = fake_http
        w.time = types.SimpleNamespace(time=lambda: clock[0], sleep=lambda s: clock.__setitem__(0, clock[0] + s))
        try:
            got = w.find_checks("sha", "o/r", "t", 900)
        finally:
            w.http_json, w.time = saved
        self.assertEqual(len(got), 2)
        self.assertIn("filter=all", urls[0])  # GitHub's default hides all but one


class TokenKind(unittest.TestCase):
    def kind(self, ok_path):
        saved = w.http_json
        w.http_json = lambda url, h: (200, {"success": True}) if ok_path and ok_path in url else (401, {"success": False})
        try:
            return w.token_kind("acct", TOKEN)
        finally:
            w.http_json = saved

    def test_kinds(self):
        self.assertEqual(self.kind("/user/tokens/verify"), "user")
        self.assertEqual(self.kind("/accounts/acct/tokens/verify"), "account")
        self.assertEqual(self.kind(None), "unknown")


if __name__ == "__main__":
    unittest.main()
