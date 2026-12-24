import type { Env } from "../env";
import { json, error } from "../lib/json";
import { sameSecret } from "../lib/secret";
import {
  getEventState, setEventMode, guardSocialOverride, degradeLevel,
  ASK_EVENT_BUDGET_USD, type EventLevel,
} from "../lib/eventMode";

// GET /api/event — public, free: what the site is currently in.
export async function eventStatus(_req: Request, env: Env) {
  const s = await getEventState(env);
  return json({
    active: s.active, level: s.level, banner: s.banner, expiresAt: s.expiresAt,
    askDegrade: s.active ? degradeLevel(s.spendUsd) : "full",
  });
}

const admin = async (req: Request, env: Env) =>
  !!env.ADMIN_TOKEN && (await sameSecret(req.headers.get("authorization") ?? "", `Bearer ${env.ADMIN_TOKEN}`));

// POST /__event (Bearer ADMIN_TOKEN) — THE one-key flip.
//   {level:"L2"|"L3", by:"hector"|"fallback", banner:"…"}  activate (72h)
//   {level:"off"}                                            kill switch
// Hector activation enables social override; fallback is technical-only.
export async function eventFlip(req: Request, env: Env) {
  if (!(await admin(req, env))) return error(404, "not found");
  const b = await req.json<any>().catch(() => ({}));
  if (!["off", "L2", "L3"].includes(b.level)) return error(400, "level must be off|L2|L3");
  if (b.by !== undefined && !["hector", "fallback"].includes(b.by)) return error(400, "by must be hector|fallback");
  const s = await setEventMode(env, {
    level: b.level as EventLevel, by: b.by ?? "hector",
    banner: typeof b.banner === "string" ? b.banner.slice(0, 300) : null,
  });
  return json({ ok: true, ...s, budgetUsd: ASK_EVENT_BUDGET_USD, askDegrade: degradeLevel(s.spendUsd) });
}

// POST /__event/social (Bearer ADMIN_TOKEN) — guardrail gate for the
// pre-approved override. Approved = in scope, caller publishes via the
// existing pipeline; held = per-post approval. Every call audit-logged.
export async function eventSocial(req: Request, env: Env) {
  if (!(await admin(req, env))) return error(404, "not found");
  const b = await req.json<any>().catch(() => ({}));
  const verdict = await guardSocialOverride(env, {
    platform: String(b.platform ?? ""), category: b.category,
    text: String(b.text ?? ""), sourceUrl: b.sourceUrl,
  });
  return json(verdict, { status: verdict.ok ? 200 : 403 });
}
