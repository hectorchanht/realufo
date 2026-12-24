# Event Mode — Disclosure Day one-key flip

Plan: `DISCLOSURE_DAY_PLAN.md` §3.5 / §3.6 / §5.3.
Approvals: Hector 2026-12-24 — "All go, i pay afford 150usd for alien
landing earth" (US$150 /ask budget + social emergency override pre-approved).

## Flip it (one step)

```bash
# Activate L2 (banner + cache profile + /ask degrade + social override), 72h
curl -X POST https://realufo.org/__event \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"level":"L2","by":"hector","banner":"Official announcement in progress — verified updates only."}'

# L3 (landing/contact): same, plus lightweight homepage
#   {"level":"L3","by":"hector","banner":"…"}

# Hector unreachable 30 min: technical-only (social override stays OFF)
#   {"level":"L2","by":"fallback","banner":"…"}

# Kill switch — everything back to normal immediately
curl -X POST https://realufo.org/__event \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"level":"off"}'
```

Status: `GET /api/event`. Activation resets event-total spend + alerts;
72h expiry auto-ends it (extend = flip again).

## What the flag controls

- **Banner** on every HTML page + **lightweight homepage** at L3.
- **Cache profile**: edge `s-maxage=900` + SWR (normal 300).
- **/ask**: cache-first (always free) → hot-question verified answers →
  degrade ladder by event-total spend vs the **US$150 hard cap**:
  <50% full · 50–80% tight per-IP · 80–100% cached-only (honest message) ·
  100% resting, zero LLM calls. Cost is call-level `usage.neurons`
  × US$0.011/1,000 (CF pricing verified 2026-12-24). Alerts at 50/80/100%,
  once each, Telegram to owner. Normal days: unchanged
  (`ASK_DAILY_MAX=2000` path, no accounting).
- **Social override** (§5.3 pre-approval): only `official-fact` /
  `archive-explainer` / `status`, English only, source/explainer link
  mandatory, 6/day/platform ceiling. Gate every draft through
  `POST /__event/social` (Bearer ADMIN_TOKEN): approved → publish via the
  existing pipeline; held → per-post approval. Every verdict audit-logged
  in `event_social_log` with full copy. Fallback activation never enables it.

## At activation, fill in

- Hot-question answers (`HOT_QUESTIONS` in `worker/lib/eventMode.ts`) with
  verified facts — null answers are never served.
- Banner text with the day's verified fact sentence.
