#!/usr/bin/env python3
"""Seam tests for check.py's exact-path dot-directory allowlist.

The allowlist lets the tracked .claude hook through; these tests fail if it
ever widens to the whole .claude/ directory or stops admitting the hook.
Run: python3 .github/dawn-gate/test_check.py
"""
import contextlib
import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402
# Loaded here so dawn-gate.yml runs the verify-gate guard on every push.
from test_verify_gate import *  # noqa: E402,F401,F403
# Same reason: README and comment claims checked against the repo.
from test_docs_drift import *  # noqa: E402,F401,F403
# Same reason: the repo's own monitors can go red.
from test_monitors import *  # noqa: E402,F401,F403


def run_gate(files):
    with tempfile.TemporaryDirectory() as root:
        for rel in files:
            path = os.path.join(root, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w") as fh:
                fh.write("x")
        out = io.StringIO()
        old = sys.argv
        sys.argv = ["check.py", root]
        try:
            with contextlib.redirect_stdout(out):
                code = check.main()
        finally:
            sys.argv = old
        return code, out.getvalue()


HOOK = [".claude/settings.json", ".claude/hooks/block-bare-deploy.sh"]


class DotPathAllowlist(unittest.TestCase):
    def test_tracked_hook_passes(self):
        code, out = run_gate(HOOK + ["README.md", "src/a.ts"])
        self.assertEqual(code, 0, out)

    def test_other_file_in_claude_fails(self):
        code, out = run_gate(HOOK + [".claude/notes.json"])
        self.assertEqual(code, 1)
        self.assertIn(".claude/notes.json", out)

    def test_other_hook_fails(self):
        code, out = run_gate(HOOK + [".claude/hooks/other.sh"])
        self.assertEqual(code, 1)
        self.assertIn(".claude/hooks/other.sh", out)

    def test_other_subdir_in_claude_fails(self):
        code, out = run_gate(HOOK + [".claude/agents/x.json"])
        self.assertEqual(code, 1)
        self.assertIn("dotfile directory: .claude/agents/", out)

    def test_internal_markdown_in_claude_fails(self):
        code, out = run_gate(HOOK + [".claude/hooks/README-plan.md"])
        self.assertEqual(code, 1)

    def test_other_dotdirs_still_fail(self):
        code, out = run_gate([".codegraph/db.json"])
        self.assertEqual(code, 1)
        self.assertIn("dotfile directory: .codegraph/", out)

    def test_internal_markdown_still_fails(self):
        code, out = run_gate(["docs/release-auto-publish.md"])
        self.assertEqual(code, 1)
        self.assertIn("internal markdown: docs/release-auto-publish.md", out)


if __name__ == "__main__":
    unittest.main()
