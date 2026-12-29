#!/usr/bin/env python3
"""The repo's own monitors must be able to go red.

- A `python ... | tee log` step without pipefail reports tee's exit code, so a
  crashed job is green and nothing downstream hears of it.
- cf_metrics_snapshot.py must say which section it could not read, never pass a
  failed read off as a number.
- A scheduled job that writes production must hand its failure to a person.

test_check.py loads this file, so it runs on every push (dawn-gate.yml).
Run: python3 .github/dawn-gate/test_monitors.py
"""
import contextlib
import importlib.util
import io
import json
import os
import re
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FLOWS = os.path.join(ROOT, ".github", "workflows")


def flow(name):
    with open(os.path.join(FLOWS, name), encoding="utf-8") as fh:
        return fh.read()


def steps(text):
    """[(name, step text)] of a workflow file; an unnamed step is named by its first line."""
    out = []
    for part in re.split(r"(?m)^      - ", text)[1:]:
        named = re.match(r"name: (.+)", part)
        out.append((named.group(1).strip() if named else part.splitlines()[0], part))
    return out


def hides_failures(step):
    """GitHub runs a step with no `shell:` as `bash -e`, which has no pipefail."""
    code = "\n".join(line for line in step.splitlines() if not line.lstrip().startswith("#"))
    piped = re.search(r"\bpython3?\b[^\n]*\| *tee\b", code)
    return bool(piped) and "pipefail" not in code and not re.search(r"(?m)^\s*shell: bash\s*$", code)


class PipedSteps(unittest.TestCase):
    def test_the_check_itself(self):
        self.assertTrue(hides_failures("run: |\n  python -m x | tee log"))
        self.assertTrue(hides_failures("run: |\n  # set -o pipefail\n  python -m x | tee log"))
        self.assertFalse(hides_failures("run: |\n  set -o pipefail\n  python -m x | tee log"))
        self.assertFalse(hides_failures("shell: bash\nrun: python -m x | tee log"))

    def test_piped_steps_can_fail(self):
        bad, piped = set(), 0
        for name in sorted(f for f in os.listdir(FLOWS) if f.endswith(".yml")):
            for step, text in steps(flow(name)):
                piped += "| tee" in text
                if hides_failures(text):
                    bad.add((name, step))
        self.assertGreater(piped, 10, "the step parser no longer finds the piped steps")
        # ingest.yml's ingest step is the known hole below; nothing may join it.
        self.assertEqual(set(), bad - {("ingest.yml", "ingest")})

    # Known hole, 2026-12-29, not fixed here: the main step of the daily ingest has no
    # pipefail. Its exit 1 (a source or file failed) is lost, the run is green,
    # ingest-failures.yml skips it and hf-dataset-sync.yml publishes. Once fixed this
    # reports "unexpected success": delete the expectedFailure line and the exception above.
    @unittest.expectedFailure
    def test_a_failed_ingest_turns_the_run_red(self):
        self.assertFalse(hides_failures(dict(steps(flow("ingest.yml")))["ingest"]))


class FailuresReachSomeone(unittest.TestCase):
    def test_failed_ingest_is_recorded(self):
        text = flow("ingest-failures.yml")
        self.assertRegex(text, r"workflows: \[ingest, voice-smoke\]")
        self.assertIn("workflow_run.conclusion != 'success'", text)

    def test_dataset_is_published_only_after_a_good_ingest(self):
        self.assertIn("workflow_run.conclusion == 'success'", flow("hf-dataset-sync.yml"))

    def test_failed_country_refresh_opens_an_issue(self):
        text = dict(steps(flow("country-archives.yml")))["Open or update the failure issue"]
        self.assertRegex(text, r"(?m)^\s*if: failure\(\)")
        self.assertIn("gh issue create", text)


def load_snapshot():
    path = os.path.join(ROOT, ".github", "scripts", "cf_metrics_snapshot.py")
    spec = importlib.util.spec_from_file_location("cf_metrics_snapshot", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class MetricsSnapshot(unittest.TestCase):
    def snapshot(self, reply):
        """Run main() with `reply(path, query)` in place of the Cloudflare API."""
        mod = load_snapshot()
        mod.req = lambda method, path, token, payload=None: reply(path, (payload or {}).get("query", ""))
        env = {"CLOUDFLARE_API_TOKEN": "t", "CLOUDFLARE_ACCOUNT_ID": "a"}
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "s.json")
            with mock.patch.dict(os.environ, env), mock.patch.object(sys, "argv", ["x", "--out", out]), \
                    contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                mod.main()
            with open(out, encoding="utf-8") as fh:
                return json.load(fh)

    @staticmethod
    def healthy(path, query):
        if path.startswith("/zones"):
            return {"success": True, "result": [{"id": "z1"}]}

        def day(date, n):
            return {"sum": {"requests": n, "cachedRequests": n // 2, "bytes": 10**9, "threats": 1},
                    "uniq": {"uniques": 7}, "dimensions": {"date": date}}
        return {"data": {"viewer": {
            # the newest row is a partial "today" and must be skipped
            "zones": [{"httpRequests1dGroups": [day("2999-01-01", 5), day("2020-01-01", 200)]}],
            "accounts": [{
                "workersInvocationsAdaptive": [{"sum": {"requests": 90, "errors": 3}}],
                "aiInferenceAdaptiveGroups": [{"sum": {"totalNeurons": 11}}],
                "r2StorageAdaptiveGroups": [{"max": {"payloadSize": 5, "metadataSize": 1, "objectCount": 2},
                                             "dimensions": {"datetime": "t"}}]}]}}}

    def test_healthy_run(self):
        s = self.snapshot(self.healthy)
        self.assertEqual(s["errors"], [])
        self.assertEqual((s["zone_24h"]["requests"], s["zone_24h"]["cache_hit_pct"]), (200, 50.0))
        self.assertEqual(s["worker_24h"]["errors"], 3)
        self.assertEqual([d["neurons"] for d in s["ai_neurons_7d"]], [11] * 7)
        self.assertEqual(s["r2"]["bytes"], 6)

    def test_one_failed_section_is_named_and_the_rest_survive(self):
        def reply(path, query):
            if "workersInvocationsAdaptive" in query:
                return {"errors": [{"message": "no access"}]}
            return self.healthy(path, query)
        s = self.snapshot(reply)
        self.assertNotIn("worker_24h", s)      # absent, not a false 0 errors
        self.assertEqual(len(s["errors"]), 1)
        self.assertIn("worker analytics", s["errors"][0])
        self.assertIn("r2", s)

    def test_rejected_token_reports_every_section(self):
        s = self.snapshot(lambda path, query: {"success": False, "http_status": 403, "body": {}})
        self.assertFalse({"zone_24h", "worker_24h", "r2"} & set(s))
        self.assertEqual({d["neurons"] for d in s["ai_neurons_7d"]}, {None})
        text = "\n".join(s["errors"])
        for section in ("zone lookup", "worker analytics", "ai neurons", "r2 storage"):
            self.assertIn(section, text)


if __name__ == "__main__":
    unittest.main()
