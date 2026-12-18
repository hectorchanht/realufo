#!/usr/bin/env python3
"""Seam tests for cf_builds_watch.py: fail if the watcher stops finding the
build, stops reading CF log lines, or ever writes a credential to the public
ops/metrics branch. Run: python3 -B .github/scripts/test_cf_builds_watch.py
"""
import os
import sys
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


if __name__ == "__main__":
    unittest.main()
