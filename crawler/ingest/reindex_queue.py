"""Record ids newly added to data/reindex-queue.txt by a push (reindex.yml's push trigger).

    python -m ingest.reindex_queue --before <sha>   # prints the ids added since <sha>, space-separated

Why a file: rebuilding a live record's derived text (record_text, summary, TL;DR, Ask
vectors) needs the repo's Cloudflare secrets, which only GitHub Actions holds. Committing
an id here runs .github/workflows/reindex.yml live for it on push to main: the change is
reviewed and versioned like code (deployed == in GitHub), and no one needs a dispatch token.
Only ids added in the push run; ids already in the file are history, never rebuilt again.
"""
import argparse, os, re, subprocess

QUEUE = os.path.join(os.path.dirname(__file__), "data", "reindex-queue.txt")
REPO_PATH = "crawler/ingest/data/reindex-queue.txt"
ID = re.compile(r"^[A-Za-z0-9._-]+$")


def parse(text: str) -> list[str]:
    out = []
    for line in text.splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        if not ID.match(line):
            raise ValueError(f"bad record id in reindex queue: {line!r}")
        out.append(line)
    return out


def added(old: str, new: str) -> list[str]:
    seen = set(parse(old))
    return list(dict.fromkeys(i for i in parse(new) if i not in seen))


def _at(sha: str) -> str:
    if not sha or set(sha) == {"0"}:          # first push of a branch: nothing before
        return ""
    r = subprocess.run(["git", "show", f"{sha}:{REPO_PATH}"], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ""   # file did not exist yet


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", required=True)
    a = ap.parse_args(argv)
    with open(QUEUE) as f:
        print(" ".join(added(_at(a.before), f.read())))


if __name__ == "__main__":
    main()
