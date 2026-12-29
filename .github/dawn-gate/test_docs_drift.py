#!/usr/bin/env python3
"""Docs-drift ratchet: what the repo says about itself must match the repo.

First drift sweep, 2026-12-29. Each check compares a claim with the code and
allows only the drift already known on that date (the KNOWN_* sets):
- new drift fails: fix the claim, or the code it describes;
- a fixed entry fails too, until it is deleted here, so the list only shrinks.

test_check.py loads this file, so it runs on every push (dawn-gate.yml).
Run: python3 .github/dawn-gate/test_docs_drift.py
"""
import json
import os
import re
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# (README, relative link target) pairs that point at nothing.
KNOWN_BROKEN_LINKS = {
    ("README.md", "CLAUDE.md"),  # check.py bans CLAUDE.md from the tree
    ("README.en.md", "CLAUDE.md"),
    ("web/README.md", "../../LICENSE"),  # one level too many
}
# Internal docs that code comments still cite; removed from the tree in 3358591.
KNOWN_REMOVED_DOCS = {
    "docs/audits/realufo-uiux-audit-2026-10-03.md",
    "docs/launch/ocr-bench.md",
    "docs/superpowers/FRONTEND-CONTEXT.md",
    "docs/superpowers/plans/009-public-api-v1.md",
    "docs/superpowers/specs/2026-10-02-realufo-ai-key-moments-design.md",
    "docs/superpowers/specs/2026-10-03-realufo-pwa-push-design.md",
    "docs/superpowers/specs/2026-10-04-media-dj-console-design.md",
    "docs/superpowers/specs/2026-10-04-realufo-early-fetch-design.md",
}
# Test files no workflow runs, so they can rot unseen.
KNOWN_UNWIRED_TESTS = {
    "db/seed.spec.ts",
    "scripts/test_article_poll.py",
    "scripts/test_check_case_sources.py",
}
# Folders a workflow runs whole: folder -> the command that must be in a workflow.
SUITES = {
    "worker/tests/": "pnpm test:worker",
    "web/src/tests/": "pnpm -C web test",
    "crawler/ingest/tests/": "pytest ingest/tests/ -q",
    "sdk/js/test/": "npm test",
    "sdk/python/tests/": "pytest tests/ -q",
}
SELF = ".github/dawn-gate/test_docs_drift.py"
TEST_FILE = re.compile(r"(^|/)(test_[^/]+\.py|[^/]+\.(test|spec)\.(ts|tsx|mjs)|smoke-test\.mjs)$")


def tracked():
    out = subprocess.run(["git", "-C", ROOT, "ls-files", "-z"], capture_output=True, check=True).stdout
    return [f for f in out.decode().split("\0") if f]


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8", errors="ignore") as fh:
        return fh.read()


FILES = tracked()


class DocsDrift(unittest.TestCase):
    def ratchet(self, found, known, what):
        self.assertEqual(set(), found - known, "new drift: " + what)
        self.assertEqual(set(), known - found, "fixed, so delete it from the KNOWN_ set: " + what)

    def test_readme_links_resolve(self):
        have, broken = set(FILES), set()
        for doc in (f for f in FILES if re.match(r"README.*\.md$", os.path.basename(f))):
            for target in re.findall(r"\]\(([^)\s]+)\)", read(doc)):
                path = target.split("#")[0]
                if not path or re.match(r"[a-z]+:", path):
                    continue
                full = os.path.normpath(os.path.join(os.path.dirname(doc), path))
                if full not in have and not any(f.startswith(full + "/") for f in have):
                    broken.add((doc, target))
        self.ratchet(broken, KNOWN_BROKEN_LINKS, "README link to a file that is not in the repo")

    def test_cited_docs_exist(self):
        cited = set()
        for f in FILES:
            if f != SELF and f.endswith((".ts", ".tsx", ".js", ".mjs", ".py", ".sql", ".css", ".html", ".sh", ".yml", ".jsonc")):
                cited.update(re.findall(r"\bdocs/[\w./-]+\.md\b", read(f)))
        # test_check.py feeds this made-up path to the gate; it is not a citation.
        cited.discard("docs/release-auto-publish.md")
        self.ratchet(cited - set(FILES), KNOWN_REMOVED_DOCS, "comment cites a doc that is not in the repo")

    def test_every_test_file_runs_in_ci(self):
        flows = "\n".join(line for f in FILES if f.startswith(".github/workflows/")
                          for line in read(f).splitlines() if not line.lstrip().startswith("#"))
        loaded = read(".github/dawn-gate/test_check.py")
        for folder, command in SUITES.items():
            self.assertIn(command, flows, folder + " is no longer run by any workflow")
        unwired = set()
        for f in filter(TEST_FILE.search, FILES):
            base = os.path.basename(f)
            if f.startswith(tuple(SUITES)) or base in flows:
                continue
            if f.startswith(".github/dawn-gate/") and "from %s import *" % base[:-3] in loaded:
                continue
            unwired.add(f)
        self.ratchet(unwired, KNOWN_UNWIRED_TESTS, "test file that no workflow runs")

    # Known wrong on 2026-12-29. Once fixed the test reports "unexpected success":
    # delete its expectedFailure line and it becomes a normal guard.
    @unittest.expectedFailure
    def test_readme_node_version_meets_engines(self):
        need = int(re.search(r"\d+", json.loads(read("package.json"))["engines"]["node"]).group())
        for doc in ("README.md", "README.en.md"):
            self.assertGreaterEqual(int(re.search(r"Node (\d+)", read(doc)).group(1)), need, doc)

    @unittest.expectedFailure
    def test_readmes_name_only_the_licence_in_LICENSE(self):
        self.assertIn("PolyForm Noncommercial", read("LICENSE"))
        for doc in ("README.md", "README.en.md", "web/README.md"):
            self.assertNotRegex(read(doc), r"AGPL|Affero", doc)


if __name__ == "__main__":
    unittest.main()
