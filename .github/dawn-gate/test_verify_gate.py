#!/usr/bin/env python3
"""Guards the pre-ship verify gate itself (Hector 2026-12-28, commit 48f9ec3).

Ruling: build, real boot, break-it, red lines, budget - all pass with evidence,
or do not ship. scripts/verify.mjs guards the product; these tests guard
verify.mjs and its wiring, so nobody can loosen, skip or unplug it unnoticed.

- Behavior: a copy of verify.mjs runs on a tiny synthetic dist, with one red
  line broken per case; the matching check must print FAIL. No build, browser
  or network. Boot/break-it need Chrome, so for those the source is pinned here
  and verify.yml runs them for real.
- Wiring: verify.yml runs the full gate, and realufo-deploy.yml runs it before
  anything reaches production.

Known holes are listed in KnownHoles. test_check.py loads this file, so it runs
on every push (dawn-gate.yml has no path filter).
Run: python3 .github/dawn-gate/test_verify_gate.py
"""
import json
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import check  # noqa: E402

GATE = "run: node scripts/verify.mjs"
SKILL = ".claude/skills/verify/SKILL.md"
FONT = "assets/space-grotesk-latin-400-normal-abc.woff2"
ENTRY = "assets/index-abc.js"
HTML = """<html><head><!--META--><title>RealUFO test</title>
<meta name="description" content="A description that is comfortably longer than fifty characters.">
<meta property="og:title" content="t"><meta property="og:description" content="d">
<meta property="og:image" content="https://realufo.org/og.png">
<meta property="og:type" content="website"><meta property="og:site_name" content="RealUFO">
<meta name="twitter:card" content="summary_large_image"><!--/META--></head><body></body></html>"""


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
        return fh.read()


def png(width, height):
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I4sII", 13, b"IHDR", width, height)


def noise(size):
    return random.Random(1).randbytes(size)  # incompressible: gzip size ~= size


def base_files():
    record = "scripts/verify-fixtures/record-cia-uap-017.json"
    return {
        "scripts/verify.mjs": read("scripts/verify.mjs"),
        record: read(record),
        "web/dist/index.html": HTML,
        "web/dist/" + ENTRY: "1",
        "web/dist/" + FONT: "1",
        "web/dist/asset-manifest.json": json.dumps(
            {"index.html": {"file": ENTRY, "assets": [FONT]}}),
        "web/dist/og.png": png(1200, 630),
        "web/dist/robots.txt": "Sitemap: https://realufo.org/sitemap.xml\n",
        "web/dist/manifest.webmanifest": "{}",
        "worker/index.ts": '"/sitemap.xml" "/sitemap-index.xml"',
        "worker/lib/meta.ts": "canonical realufo.org",
    }


def swap(rel, old, new):
    def change(files):
        assert old in files[rel], "%r not in %s" % (old, rel)
        files[rel] = files[rel].replace(old, new)
    return change


def put(rel, content):
    return lambda files: files.__setitem__(rel, content)


INDEX = "web/dist/index.html"
RECORD = "scripts/verify-fixtures/record-cia-uap-017.json"
# (what is broken, check that must go red, how to break it)
BROKEN = [
    ("first download over 445 KB", "budget first-download",
     put("web/dist/" + ENTRY, noise(446_000))),
    ("precache over 480 KB", "budget sw-precache",
     put("web/dist/" + FONT, noise(481_000))),
    ("title gone", "meta/og intact", swap(INDEX, "<title>RealUFO", "<title>Other")),
    ("description gone", "meta/og intact", swap(INDEX, 'name="description"', 'name="x"')),
    ("og:title gone", "meta/og intact", swap(INDEX, "og:title", "x")),
    ("og:description gone", "meta/og intact", swap(INDEX, "og:description", "x")),
    ("og:image relative", "meta/og intact", swap(INDEX, "https://realufo.org/og.png", "/og.png")),
    ("og:type gone", "meta/og intact", swap(INDEX, "og:type", "x")),
    ("og:site_name gone", "meta/og intact", swap(INDEX, "og:site_name", "x")),
    ("small twitter card", "meta/og intact", swap(INDEX, "summary_large_image", "summary")),
    ("META marker gone", "meta/og intact", swap(INDEX, "<!--/META-->", "")),
    ("og.png wrong size", "og:image 1200x630", put("web/dist/og.png", png(600, 315))),
    ("robots without sitemap", "seo surface", put("web/dist/robots.txt", "User-agent: *\n")),
    ("sitemap route gone", "seo surface", swap("worker/index.ts", '"/sitemap.xml"', "")),
    ("sitemap index route gone", "seo surface", swap("worker/index.ts", '"/sitemap-index.xml"', "")),
    ("canonical gone", "seo surface", swap("worker/lib/meta.ts", "canonical", "")),
    ("Chinese in head", "social/meta English-only", swap(INDEX, "RealUFO test", "RealUFO 真相")),
    ("Chinese in manifest", "social/meta English-only",
     put("web/dist/manifest.webmanifest", '{"name":"真相"}')),
    ("source not war.gov", "war.gov source pinned",
     swap(RECORD, "https://www.war.gov/", "https://example.com/")),
]
STATIC_CHECKS = sorted({name for _, name, _ in BROKEN})


def run_gate(change=None, args=("--skip-build",)):
    """Run the real verify.mjs on a synthetic repo; return (exit code, {check: verdict}, output)."""
    files = base_files()
    if change:
        change(files)
    with tempfile.TemporaryDirectory() as root:
        root = os.path.realpath(root)
        for rel, content in files.items():
            path = os.path.join(root, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as fh:
                fh.write(content if isinstance(content, bytes) else content.encode("utf-8"))
        env = dict(os.environ,
                   VERIFY_API_ORIGIN="http://127.0.0.1:9",  # unreachable: use the fixtures
                   VERIFY_EVIDENCE_DIR=os.path.join(root, "evidence"),
                   CHROME_PATH=os.path.join(root, "no-chrome"))  # stop before the browser part
        run = subprocess.run(["node", "scripts/verify.mjs", *args], cwd=root, env=env,
                             capture_output=True, text=True, encoding="utf-8", timeout=90)
        out = run.stdout + run.stderr
        report = os.path.join(root, "evidence", "report.md")
        if os.path.exists(report):
            with open(report, encoding="utf-8") as fh:
                out += "\n[report.md]\n" + fh.read()
    verdicts = {name: verdict for verdict, name in
                re.findall(r"^(PASS|FAIL)  (.+?) — ", run.stdout, re.M)}
    return run.returncode, verdicts, out


@unittest.skipIf(shutil.which("node") is None and not os.environ.get("CI"), "needs node")
class RedLinesStillBite(unittest.TestCase):
    def test_each_broken_red_line_goes_red(self):
        # Each run mostly sleeps between API retries, so they can all overlap.
        with ThreadPoolExecutor(20) as pool:
            clean = pool.submit(run_gate)
            broken = [(label, name, pool.submit(run_gate, change)) for label, name, change in BROKEN]
            _, verdicts, out = clean.result()
            for name in STATIC_CHECKS:
                self.assertEqual(verdicts.get(name), "PASS", "clean dist: %s\n%s" % (name, out))
            for label, name, future in broken:
                with self.subTest(label):
                    _, verdicts, out = future.result()
                    self.assertEqual(verdicts.get(name), "FAIL", out)

    def test_failed_build_exits_1(self):
        # No web/package.json in the synthetic repo, so the build step fails.
        code, verdicts, out = run_gate(args=())
        self.assertEqual(verdicts.get("build"), "FAIL", out)
        self.assertEqual(code, 1, out)

    def test_any_failed_check_means_exit_1(self):
        source = read("scripts/verify.mjs")
        self.assertIn("const failed = results.filter((r) => !r.pass);", source)
        self.assertIn("process.exit(failed.length ? 1 : 0);", source)


class BootAndBreakItStillInGate(unittest.TestCase):
    def test_browser_checks_present(self):
        # Each check's condition, up to the next statement, must hold these terms.
        source = read("scripts/verify.mjs")
        for name, terms in {
            "boot home 390px": ["homeOk", "pageErrors.length === 0"],
            "boot doc page": ["docOk", "docText.includes(DOC_ID)", "pageErrors.length === 0"],
            "war.gov values verbatim on page": ["verbatim.length >= 3", 'warLink.includes("war.gov")'],
            "break: weird search input": ["dialogs.length === 0", "pageErrors.length === 0"],
            "break: Escape + back": ["pageErrors.length === 0"],
            "break: same link double-click": ["pageErrors.length === 0"],
            "break: old/corrupt localStorage": ["oldOk", "pageErrors.length === 0"],
            "live entry hash == booted dist": ["liveEntry === entryJs"],
        }.items():
            with self.subTest(name):
                call = re.search(r'^ *check\("%s",(.*?);$' % re.escape(name), source, re.M | re.S)
                self.assertIsNotNone(call, "check removed from scripts/verify.mjs")
                for term in terms:
                    self.assertIn(term, call.group(1))


def steps(workflow):
    """The `- ` items under `steps:`, comments dropped (stdlib only, so no YAML parser)."""
    lines = [l for l in read(workflow).splitlines() if not l.lstrip().startswith("#")]
    return re.split(r"^      - ", "\n".join(lines).split("    steps:\n", 1)[1], flags=re.M)[1:]


def gate_index(items):
    hits = [i for i, step in enumerate(items)
            if GATE in [re.sub(r"^- ", "", line.strip()) for line in step.splitlines()]]
    return hits[0] if hits else None


class GateStaysWired(unittest.TestCase):
    def assert_blocking_gate(self, workflow):
        items = steps(workflow)
        at = gate_index(items)
        self.assertIsNotNone(at, "%s no longer has a step `%s`" % (workflow, GATE))
        self.assertNotRegex(items[at], r"(?m)^\s*if:", "gate step must not be conditional")
        self.assertNotIn("continue-on-error", read(workflow))
        return items, at

    def test_ci_runs_full_gate(self):
        path = ".github/workflows/verify.yml"
        self.assert_blocking_gate(path)
        text = read(path)
        self.assertRegex(text, r"(?m)^  pull_request:\s*$")
        self.assertRegex(text, r"(?m)^  push:\n    branches: \[main\]")
        for watched in ("web/**", "worker/**", "scripts/verify.mjs"):
            self.assertIn('- "%s"' % watched, text)
        self.assertRegex(text, r"if: always\(\)\n\s+uses: actions/upload-artifact")

    def test_deploy_workflow_runs_gate_before_production(self):
        items, at = self.assert_blocking_gate(".github/workflows/realufo-deploy.yml")
        prod = [i for i, s in enumerate(items) if re.search(r"wrangler .*(deploy|--remote)", s)]
        self.assertTrue(prod, "deploy step not found; update this test with the new deploy command")
        self.assertLess(at, min(prod), "verify must run before anything touches production")
        for i in prod:
            self.assertNotRegex(items[i], r"(?m)^\s*if:", "a condition can deploy past a red gate")

    def test_skill_and_script_entry_points(self):
        self.assertEqual(json.loads(read("package.json"))["scripts"].get("verify"),
                         "node scripts/verify.mjs")
        self.assertIn("node scripts/verify.mjs", read(SKILL))
        self.assertIn(SKILL, check.EXTRA_ALLOWED_DOTPATHS)


class KnownHoles(unittest.TestCase):
    """Where the gate falls short of the ruling, found 2026-12-29 and not fixed here.

    1. Cloudflare Workers Builds deploys every push to main without waiting for
       verify.yml: verify was red on 48f9ec3 and f244cc6, yet both production
       builds succeeded. That trigger is a Cloudflare setting, so no test here.
    2. `pnpm run deploy` never runs the gate (tested below).
    3. A failed build exits 1 but crashes before writing the report: finish()
       reads `apiMode` before its `let` runs (tested below).

    Once a hole is fixed its test reports "unexpected success": delete that
    expectedFailure line and the test becomes a normal guard.
    """

    @unittest.expectedFailure
    def test_pnpm_deploy_runs_gate_first(self):
        deploy = json.loads(read("package.json"))["scripts"]["deploy"]
        self.assertRegex(deploy, r"(verify\.mjs|pnpm (run )?verify)\b.*wrangler deploy")

    @unittest.skipIf(shutil.which("node") is None and not os.environ.get("CI"), "needs node")
    @unittest.expectedFailure
    def test_failed_build_leaves_evidence(self):
        _, _, out = run_gate(args=())
        self.assertIn("1 FAILED — do not ship.", out)


if __name__ == "__main__":
    unittest.main()
