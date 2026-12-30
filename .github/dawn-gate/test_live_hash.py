#!/usr/bin/env python3
"""The verify gate's live-hash check tells "not deployed yet" from "live is wrong".

Runs the real scripts/verify.mjs in a synthetic git repo against a local HTTP
server that plays realufo.org. No build, no browser, no network. The commit
tagged `live` is the deployed one:
- live serves another bundle, bundle inputs changed since `live` -> SKIP
- live serves another bundle, inputs unchanged                   -> FAIL
- the live commit is unknown                                     -> FAIL (fail closed)

Run: python3 .github/dawn-gate/test_live_hash.py
"""
import json
import os
import re
import shutil
import struct
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NAME = "live entry hash == booted dist"
RECORD = "scripts/verify-fixtures/record-cia-uap-017.json"
FILES = {
    "web/src/Pursue.tsx": 'import { HTML } from "../../worker/lib/pursue";\nHTML;\n',
    "web/src/tests/a.test.ts": "1;\n",
    "worker/lib/pursue.ts": 'import { YEAR } from "./year";\nexport const HTML = `old ${YEAR}`;\n',
    "worker/lib/year.ts": "export const YEAR = 2026;\n",
    "worker/index.ts": '"/sitemap.xml" "/sitemap-index.xml"\n',
    "worker/lib/meta.ts": "canonical realufo.org\n",
    "web/dist/index.html": "<html></html>",
    "web/dist/assets/index-local.js": "1",
    "web/dist/asset-manifest.json": json.dumps({"index.html": {"file": "assets/index-local.js"}}),
    "web/dist/robots.txt": "",
    "web/dist/manifest.webmanifest": "{}",
    ".gitignore": "web/dist/\nevidence/\n",
}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
        return fh.read()


def write(root, rel, content):
    path = os.path.join(root, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(content if isinstance(content, bytes) else content.encode("utf-8"))


def live_verdict(live_js, change=None, commit=False, ref="live"):
    """(verdict of the live-hash check, full output). The gate crashes at the missing Chrome, after this check."""
    class Live(BaseHTTPRequestHandler):
        def do_GET(self):
            body = (read(RECORD) if self.path.startswith("/api/")
                    else '<script src="/assets/%s"></script>' % live_js).encode("utf-8")
            self.send_response(200)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Live)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with tempfile.TemporaryDirectory() as root:
            root = os.path.realpath(root)
            # A git hook exports GIT_DIR; the synthetic repo must not inherit it.
            env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

            def git(*args):
                subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com",
                                "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", *args],
                               cwd=root, env=env, check=True, capture_output=True)

            for rel, content in FILES.items():
                write(root, rel, content)
            for rel in ("scripts/verify.mjs", "web/scripts/bundle-size.mjs", RECORD):
                write(root, rel, read(rel))
            write(root, "web/dist/og.png", b"\x89PNG\r\n\x1a\n" + struct.pack(">I4sII", 13, b"IHDR", 1200, 630))
            git("init", "-q")
            git("add", ".")
            git("commit", "-qm", "live")
            git("tag", "live")
            if change:
                write(root, change, "// changed\n" + FILES[change])
            if commit:
                git("commit", "-qam", "change")
            env.update(VERIFY_API_ORIGIN="http://127.0.0.1:%d" % server.server_port,
                       VERIFY_EVIDENCE_DIR=os.path.join(root, "evidence"),
                       VERIFY_LIVE_REF=ref,
                       CHROME_PATH=os.path.join(root, "no-chrome"))
            run = subprocess.run(["node", "scripts/verify.mjs", "--skip-build"], cwd=root, env=env,
                                 capture_output=True, text=True, encoding="utf-8", timeout=90)
            out = run.stdout + run.stderr
            report = os.path.join(root, "evidence", "report.md")
            if os.path.exists(report):
                out += "\n[report.md]\n" + read(report)
    finally:
        server.shutdown()
        server.server_close()
    hit = re.search(r"^(PASS|FAIL|SKIP)  %s" % re.escape(NAME), out, re.M)
    return hit and hit.group(1), out


@unittest.skipIf(shutil.which("node") is None and not os.environ.get("CI"), "needs node")
class LiveHash(unittest.TestCase):
    def expect(self, verdict, **kw):
        got, out = live_verdict(**kw)
        self.assertEqual(got, verdict, out)

    def test_same_bundle_passes(self):
        self.expect("PASS", live_js="index-local.js")

    def test_undeployed_web_change_skips(self):
        self.expect("SKIP", live_js="index-old.js", change="web/src/Pursue.tsx")

    def test_undeployed_worker_text_in_the_bundle_skips(self):
        # /pursue text lives in worker/lib but ships in the web bundle.
        self.expect("SKIP", live_js="index-old.js", change="worker/lib/pursue.ts", commit=True)

    def test_undeployed_transitive_import_skips(self):
        self.expect("SKIP", live_js="index-old.js", change="worker/lib/year.ts", commit=True)

    def test_wrong_live_bundle_fails_when_nothing_changed(self):
        self.expect("FAIL", live_js="index-old.js")

    def test_change_outside_the_bundle_is_no_excuse(self):
        for path in ("worker/lib/meta.ts", "web/src/tests/a.test.ts"):
            with self.subTest(path):
                self.expect("FAIL", live_js="index-old.js", change=path, commit=True)

    def test_unknown_live_commit_fails(self):
        self.expect("FAIL", live_js="index-old.js", change="web/src/Pursue.tsx", ref="no-such-ref")

    def test_a_skip_does_not_fail_the_run(self):
        self.assertIn("results.push({ name, pass: true, evidence: `SKIP: ${why}` });", read("scripts/verify.mjs"))

    def test_a_crash_leaves_a_failed_report(self):
        # The missing Chrome crashes the gate; CI run 52762042603 did so without evidence.
        _, out = live_verdict(live_js="index-local.js")
        self.assertIn("| gate ran to the end | FAIL |", out.partition("[report.md]")[2])


if __name__ == "__main__":
    unittest.main()
