#!/usr/bin/env python3
"""Dawn Gate - internal-content leak check.

Hector's law (2026-11-19): no .planning, no internal markdown, no secret
files in any Dawn repo tree. This check runs in CI on every push
(.github/workflows/dawn-gate.yml) and locally via .githooks/pre-push.
It is self-contained (Python 3 standard library only).

Usage: python3 check.py [repo-root]   (default: current directory)
Exit code 0 = clean, 1 = violations found.
"""
import os
import re
import sys

# Per-repo configuration (baked in when this file was installed).
EXTRA_ALLOWED_MD = []
KEEP_PREFIXES = []
EXTRA_ALLOWED_DOTDIRS = []
# Exact files allowed inside an otherwise-banned dot-directory. Everything else
# in that directory still fails. realufo: the tracked Claude Code hook that
# blocks a bare `wrangler deploy` (it skips D1 migrations; 500s on 2026-10-02),
# tracked so every clone and agent gets it (5679936, f079451).
EXTRA_ALLOWED_DOTPATHS = ['.claude/settings.json', '.claude/hooks/block-bare-deploy.sh', '.claude/skills/verify/SKILL.md']
# Exact paths exempt from the secret-NAME rule only (verified source files whose
# names contain "secret" but which hold no credentials, e.g. crypto code).
SECRET_EXEMPT_PATHS = ['.github/workflows/cf-pennyvest-secrets.yml', 'worker/lib/secret.ts']

# .well-known is a public web standard directory (served on purpose), never a leak.
ALLOWED_DOTDIRS = {".git", ".github", ".githooks", ".well-known"} | set(EXTRA_ALLOWED_DOTDIRS)
BANNED_DIRS = {".planning", "plans"}
SECRET_EXEMPT = {".env.example", ".env.sample", ".env.template"}
# "secret" anywhere in a name is a hit, except inside the ordinary words secretary,
# secretaries, secretariat(s), secretarial (news slugs: "...-secretary-general.mp4").
# Only the whole word is excused: "secretarykey.json" and "secretary-secret.json" still hit.
SECRET_WORD = re.compile(r"secret(?!ar(?:y|ies|iats?|ial)(?![a-z]))")


def md_allowed(rel_path):
    base = os.path.basename(rel_path)
    if base in EXTRA_ALLOWED_MD:
        return True
    stem = base[:-3] if base.lower().endswith(".md") else base
    if stem == "README" or stem.startswith(("README.", "README-", "README_")):
        return True
    if stem in ("LICENSE", "LICENCE", "NOTICE") or stem.startswith(("LICENSE-", "LICENCE-")):
        return True
    norm = rel_path.replace(os.sep, "/")
    if norm in EXTRA_ALLOWED_DOTPATHS:
        return True
    return any(norm.startswith(p) for p in KEEP_PREFIXES)


def is_secret_name(base):
    low = base.lower()
    if low in SECRET_EXEMPT:
        return False
    if low.startswith(".env") and low.endswith((".example", ".sample", ".template")):
        return False  # env templates with placeholder values are documentation
    if low == ".env" or low.startswith(".env."):
        return True
    if low.endswith(".pem") or low.endswith(".key"):
        return True
    if SECRET_WORD.search(low) or "credential" in low:
        return True
    return False


def partly_allowed(rel_dir):
    """True if an allowlisted exact path lives under this banned dot-dir."""
    return any(p.startswith(rel_dir + "/") for p in EXTRA_ALLOWED_DOTPATHS)


def in_banned_dotdir(rel_dir):
    return any(part.startswith(".") and part not in ALLOWED_DOTDIRS
               for part in rel_dir.split("/") if part)


def main():
    root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    violations = []
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root).replace(os.sep, "/")
        if rel_dir == ".":
            rel_dir = ""
        keep_dirs = []
        for d in dirnames:
            rel = (rel_dir + "/" + d).lstrip("/")
            if d in BANNED_DIRS:
                violations.append("banned directory: " + rel + "/")
            elif (d.startswith(".") and d not in ALLOWED_DOTDIRS) or in_banned_dotdir(rel_dir):
                if partly_allowed(rel):
                    keep_dirs.append(d)
                else:
                    violations.append("dotfile directory: " + rel + "/")
            else:
                keep_dirs.append(d)
        dirnames[:] = keep_dirs
        for f in filenames:
            rel = (rel_dir + "/" + f).lstrip("/")
            if in_banned_dotdir(rel_dir) and rel not in EXTRA_ALLOWED_DOTPATHS:
                violations.append("dotfile directory file: " + rel)
                continue
            if f.lower().endswith(".md") and not md_allowed(rel):
                violations.append("internal markdown: " + rel)
            if is_secret_name(f) and rel not in SECRET_EXEMPT_PATHS:
                violations.append("secret-pattern file: " + rel)
    if violations:
        print("Dawn Gate: FAIL - internal content must not be pushed:")
        for v in violations:
            print("  - " + v)
        return 1
    print("Dawn Gate: OK - no internal content found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
