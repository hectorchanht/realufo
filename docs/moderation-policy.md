# RealUFO moderation policy

Hector's ruling (2026-12-24): **the AI moderator does justice. Nobody is ever
blocked because of spam-report count. Blocking is only for real bad behaviour.**
The judging criteria below are Emma's to decide and tune; this file is the
record. Implementation: `worker/lib/moderation.ts` (judge),
`worker/routes/moderation.ts` (report/appeal/admin), migration `0058`.

## Principles

1. **Evidence, not votes.** A report is only a signal to re-judge the content
   on its own behaviour. The report count is shown to admins for triage and
   **never enters the score**. A thousand reports on an innocent post change
   nothing; one report on a threat removes it.
2. **Viewpoints are never punished.** Skepticism, belief, criticism of
   governments or of RealUFO, profanity, and heated argument are allowed.
   Only behaviour is judged.
3. **Presumption of innocence.** Below the hold threshold a post is visible
   with no AI call. Held/removed content is kept (evidence), the author is
   told the reason and the appeal path, and an admin can restore it.
4. **Bans are for repeat severe behaviour only** — never for spam, never for
   being reported, never for a first offence.

## How a write is judged

Deterministic signals score the content first. Score ≥ 100 removes at once.
Score below the hold threshold (50; higher for established good history) is
visible. The band in between is borderline: deterministic rules would hold it,
so Workers AI (`@cf/qwen/qwen3.8-27b`) adjudicates allow / hold / remove on
the content itself, with the post treated as untrusted text.

| Signal | Points | Notes |
| --- | ---: | --- |
| Threat of violence (targeted) | 100 severe | incl. Cantonese forms |
| Encouraging self-harm | 100 severe | |
| Doxxing (labelled private address/phone/email, SSN shape) | 100 severe | a bare email/phone scores 10/25, not removal |
| `javascript:` / `data:text/html` link | 100 severe | |
| Credential-harvesting link | 100 severe | password ask + link, lookalike login domains |
| Executable download link (.exe/.scr/.apk/…) | 75 | |
| Coordinated burst (same body or link set, ≥5 other actors in 1h) | 85 | ≥3 other actors: 60 |
| Impersonating staff (handle) | 60 | claim in body: 55 |
| Exact duplicate of own recent post | 60 | near-duplicate (token Jaccard ≥ 0.85): 45; short bodies exempt |
| Link flood (≥6 links) | 55 | 4–5 links: 40; 3 links: 28; link-dense short post: +10 |
| Targeted slur | 55 | directed insult: 35 |
| Strong spam promo (crypto giveaway, casino, get-rich) | 45 | generic promo: 25; contact solicitation: 30 |
| Flood velocity (≥12 writes/10min) | 40 | ≥8: 28; ≥5: 16 |
| New-actor velocity (good history <3, ≥3 writes/10min) | 25 | first write with ≥3 links: +15 |
| Shouting / repeated text | 15 | |

**Good history:** ≥10 visible writes raises the hold threshold 50 → 70;
≥50 raises it to 80. It never exempts severe behaviour (100 removes anyone).

**AI band:** score in [hold threshold, 100). AI *allow* makes it visible,
except a score ≥85 still holds (strong deterministic evidence is not waved
through). AI *hold* holds; AI *remove* removes. Verdicts are cached by
normalized-body hash, so a flood repeating one body costs one model call.
Daily budget `MOD_AI_DAILY_MAX` (default 500 calls/day); on budget exhaustion
or AI error the post **holds** for human review — never silently allowed,
never silently removed.

## States and consequences

- `visible` — normal. Counts toward reply/img counts; notifications fire.
- `held` — inserted but invisible to readers, uncounted, no notifications.
  Author sees state + reason + appeal path in the response.
- `removed` — same invisibility; images are not stored. A strike is recorded
  (severe strike if the signal was severe).
- **Ban:** 2nd severe strike → 7 days; 3rd+ → 30 days. Admins can ban/unban
  manually. A banned browser gets 403 with the appeal path. (Identity is the
  anonymous browser id; rotating it evades a ban — the per-IP rate limit is
  the backstop, and banning shared IPs would punish households, so we don't.)

## Endpoints

- `POST /api/mod/report` `{target_type, target_id, reason?}` — one report per
  reporter per target; triggers an evidence re-judge; returns current state.
- `POST /api/mod/appeal` `{target_type, target_id, message?}` — author only,
  held/removed only, one open appeal per target.
- `GET /api/mod/queue` (Bearer `ADMIN_TOKEN`) — held/removed items, open
  appeals, metrics (counts by state/reason, reports, appeals, bans, AI calls
  today vs budget).
- `POST /api/mod/action` (Bearer `ADMIN_TOKEN`) — `restore` / `remove` a
  target (resolves its appeals, fixes thread counts), `ban` / `unban` an actor.

Every judgement, report re-judge, appeal, and admin action is appended to
`mod_actions` with score, signals, and body/link hashes — the evidence log.
