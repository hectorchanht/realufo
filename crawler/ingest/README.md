# ingest — scheduled US UAP auto-mirror

Runs in GitHub Actions. Crawls wargov/aaro/nasa/nara, mirrors new files to R2,
upserts D1. Idempotent: re-runs only add what's new.

## Secrets (repo Settings → Actions)
- CLOUDFLARE_API_TOKEN — custom token scoped to account f1868a071996e836eae6da2b65f37929 with
  Account · Workers R2 Storage · Edit, Account · D1 · Edit, Account · Workers AI · Read + Edit,
  Account · Vectorize · Edit (the last two are for `ingest.textindex`)
- CLOUDFLARE_ACCOUNT_ID — f1868a071996e836eae6da2b65f37929

## Run locally (dry)
    cd crawler && pip install -r ingest/requirements.txt
    CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... python -m ingest --dry-run

## FBI Records Vault (`--sources fbi`)
`sources/fbi_vault.py` mirrors the 16 parts of https://vault.fbi.gov/UFO (archive `fbi`,
records `FBI-VAULT-UFO-01`…`16`). The collection is closed, so it is not in the daily
schedule; run it by hand: Actions → ingest → sources=fbi (dry run first, then dry_run=false).
Verify: `curl 'https://realufo.org/api/records?archive=fbi'` → 16 records once the
3-hourly cron flips them from pending to live.

## First live run
1. Actions → ingest → Run workflow → dry_run=false, sources=nara (small).
2. Verify: curl https://realufo.org/api/records?archive=nara
3. When happy, flip the workflow's scheduled run to real (remove the --dry-run
   default in ingest.yml) and let the daily cron take over.

## Re-mirror drifted files (`ingest.resync`)
Runs right after ingest. Agencies re-publish files under the same URL; ingest mirrors a URL only
once, so the R2 copy would keep the old bytes. Each run sha256-compares the official file with the
R2 copy for a rotating slice (15/day, so every file within ~9 days) plus every key in
`data/resync-queue.txt`, re-mirrors on a difference (only a real PDF/image of at least 1 KB, never
an HTML error page) and requeues everything derived from the old bytes (`record_ocr`, `record_text`,
`text_index`, `record_tldr`) so ocr → fulltext → summaries → textindex rebuild it.
`python -m ingest.resync --dry-run` reports drift; `--only <key part>` checks one file.

## Rebuild a live record's text (`data/reindex-queue.txt`)
Add the record id to `crawler/ingest/data/reindex-queue.txt` and push to `main`: the `reindex`
workflow runs live for the ids added in that push (requeue → fulltext → summaries → textindex →
tldr → cards → IndexNow). No dispatch token needed; old lines stay as history.

## Fix a live record's value (`db/fixes/*.sql`)
Ingest is INSERT OR IGNORE, so an official source's later edit never reaches a live row by itself.
Add a new `db/fixes/<date>-<what>.sql` holding only `UPDATE records SET <text column>='…' WHERE id IN (…);`
(plus commented reverts; a wrong TL;DR: `UPDATE record_tldr SET bullets='[…]' WHERE record_id IN (…);`) and push to `main`: the `db-fixes` workflow checks it, prints the old values,
applies it to D1, reads the values back, then rebuilds Ask vectors → tldr → cards → IndexNow for the
changed ids. Only files added in that push run; to change or undo a fix, add another file.
Restoring the source's own text: put the value on the line after `SET summary=`, so the fidelity eval
does not read it as a deliberate correction of ours and still reports the next drift.

## Ask index (`ingest.textindex`)
Runs after thumbs. Embeds each live record (card + PDF page text) into the
`realufo-chunks` Vectorize index; progress in D1 `text_index`.
Locally: `cd crawler && python3 -m ingest.textindex --dry-run --limit 2`
(reads CLOUDFLARE_* from the environment; the repo-root `.env` holds them).

## Re-OCR (`ingest.ocr`)
Runs before fulltext. For each live PDF without a `record_ocr` row: pages whose
pdftotext layer reads as text keep it, the rest are OCR'd with PaddleOCR PP-OCRv5
(mobile det + English rec @200 dpi); all pages go to R2 `text/<id>.json` and one
`record_fts` search row per page, then D1 `record_ocr` (+ requeue of record_text /
text_index when anything was OCR'd). fulltext, summaries and textindex read that R2
file for records with a marker. `--fts-only` rewrites the search rows from R2.
Paddle needs Python <=3.12 — locally use the venv (see the `ocr-full-text` skill):
`cd crawler && uv venv --python 3.12 .venv-ocr && uv pip install --python .venv-ocr/bin/python -r ingest/requirements.txt -r ingest/requirements-ocr.txt`
Re-OCR a record: delete its `record_ocr` row, rerun, and purge `text/<id>.json`
from the assets.realufo.org cache (1-month Cache Rule).
