---
name: verify
description: RealUFO pre-ship verification gate. Run before any deploy/push that touches web, worker meta/sitemap, or public copy. Build, real boot, break-it tests, red lines, budget — all must pass with evidence, or do not ship.
---

# RealUFO Verify — 上線前必過

Hector 2026-12-28. Boris three steps + Dawn Checklist Gate
(Dawn-Poteto-Standard §8): build it, boot it for real, try to break it.
"Done" = boot works + gate all green + evidence attached. Filed / pushed /
deployed / HTTP 200 is not done. One item failing = say which, where stuck,
next step — never claim done.

## Launch

```sh
node scripts/verify.mjs            # full gate: build + boot + break + red lines
node scripts/verify.mjs --skip-build   # reuse existing web/dist
```

Zero dependencies: Node built-ins + headless Chrome over CDP
(`CHROME_PATH` overrides auto-detection: Playwright cache, then system
Chrome). `/api` is proxied read-only (GET only) to `VERIFY_API_ORIGIN`
(default `https://realufo.org`). Exit 0 = ship, exit 1 = do not ship.

CI: `.github/workflows/verify.yml` runs it on push/PR and uploads the
evidence artifact; `realufo-deploy.yml` runs it before deploying, so a
red gate blocks the deploy.

## Doctor

- No Chrome found → install Chromium or set `CHROME_PATH`.
- No pnpm → the script falls back to `web/node_modules/.bin` (tsc + vite).
- VM Chrome cannot use the egress proxy, so live boot evidence =
  local prod `dist` boot + entry-asset hash identical to live
  (the gate checks this; offline or before the deploy it reports SKIP,
  never a silent pass).
- API origin unreachable (Cloudflare blocks some CI egress IPs) → the
  gate falls back to the verbatim snapshot in `scripts/verify-fixtures/`
  and marks every affected line `mode=fixture`; live-hash reports SKIP.
  A fixture run proves the app; only a live run proves app + origin, so
  the pre-ship run that counts is a live one. Refresh fixtures by
  recapturing the same endpoints from the live API.

## Drive

The gate drives the real app at 390×844: home boot → click a doc link →
doc page (`/doc/CIA-UAP-017` pinned) → archive search with hostile input
(`<script>`, emoji, 400 chars, `%`) → Escape + history back → same link
double-clicked → reload with legacy/corrupt `localStorage`
(`ufo_anon`, `realufo.askHistory`, `ru:media-presets`,
`realufo:lastRoute`, `realufo.askAi.v1`). Any page error or JS dialog
fails the run.

## Evidence

Every run writes `verify-evidence/<iso>/` (gitignored; CI artifact):
`report.md` + `report.json` with per-check PASS/FAIL and the numbers,
plus `boot-home-390.png` and `boot-doc-390.png`. Open the screenshots
and look — a green report nobody eyeballed is not verification.

Checklist (all must pass):

- [ ] Build succeeds (includes the bundle-budget gate in `pnpm build`)
- [ ] Budget: first download ≤ 445 KB gz, SW precache ≤ 480 KB gz
      (baseline 430.8 / 462.7, 2026-12-28; ratchet down only)
- [ ] Boot home + doc page at 390px, screenshots, zero page errors
- [ ] Break-it: weird search, Escape/back, double-click, old data
- [ ] Red line: war.gov values verbatim — pinned record's title/date/
      place/VIRIN render exactly as the API serves them, source link
      points at war.gov; never edit record values to fit the UI
- [ ] Red line: meta/og/twitter tags + `<!--META-->` markers intact,
      og.png is 1200×630
- [ ] Red line: SEO surface — robots sitemaps, worker sitemap routes,
      canonical on realufo.org
- [ ] Red line: social/meta English only — no CJK in head meta,
      manifest, robots (the zh-Hant UI itself is intentional)
- [ ] Live entry hash == booted dist hash. SKIP only when offline, or when
      the bundle's inputs (`web/` + the `worker/` modules it imports)
      differ from the live commit (`VERIFY_LIVE_REF`, default
      `origin/main`): not deployed yet. After the deploy, `git fetch` and
      rerun; it must then PASS
- [ ] After the deploy, a text change is read on the live page as rendered
      (curl can show pre-rendered HTML up to an hour old):
      `node scripts/read-live.mjs /pursue "<new text>" --absent "<old text>"`

## Cleanup

Evidence dirs accumulate under `verify-evidence/` — delete old ones
freely; they are reproducible by rerunning. The gate clears the
`localStorage` it seeded and kills its Chrome + static server.

## Helpers

Prove the gate can fail before trusting it (failing fixtures, in-memory
only, nothing on disk touched — rerun clean to restore):

```sh
node scripts/verify.mjs --skip-build --fixture=break-meta    # must exit 1
node scripts/verify.mjs --skip-build --fixture=break-budget  # must exit 1
```

Every new red line or break-it case lands as a check in
`scripts/verify.mjs` in the same change that introduces the rule —
a rule without an enforcer is unfinished.
