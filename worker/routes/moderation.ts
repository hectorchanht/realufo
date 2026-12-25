// Moderation endpoints (dawn-ai internal/realufo/moderation-policy.md).
// Justice rule: a report is only a signal to re-judge the content on its own
// evidence — report count never enters the score and can never block anyone.
import type { Env } from "../env";
import { json, error } from "../lib/json";
import { actorId, postActor } from "../lib/anon";
import { allowWrite } from "../lib/ratelimit";
import { sameSecret } from "../lib/secret";
import {
  applyModState, getTarget, judgeContent, recordJudgement,
  type ModState, type ModTarget,
} from "../lib/moderation";

const TYPES = ["post", "comment", "thread"] as const;
const isType = (v: unknown): v is ModTarget => TYPES.includes(v as ModTarget);
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

async function adminOK(req: Request, env: Env) {
  // Same pattern as routes/job.ts: unset token or wrong bearer = 404, the
  // endpoint does not advertise itself.
  return !!env.ADMIN_TOKEN && (await sameSecret(req.headers.get("authorization") ?? "", `Bearer ${env.ADMIN_TOKEN}`));
}

// The content a report or appeal names: the parsed body and its target, or the Response that refuses it.
async function readTarget(req: Request, env: Env) {
  const b = await req.json<any>().catch(() => null);
  if (!b || !isType(b.target_type) || typeof b.target_id !== "string") return error(400, "need {target_type, target_id}");
  const target = await getTarget(env, b.target_type, b.target_id);
  if (!target) return error(404, "target not found");
  return { b, target };
}

// POST /api/mod/report {target_type, target_id, reason?}
export async function reportContent(req: Request, env: Env) {
  const named = await readTarget(req, env);
  if (named instanceof Response) return named;
  const { b, target } = named;
  if (!(await allowWrite(env, req, "mod_report"))) return error(429, "slow down");
  const reporter = await actorId(req, env.ANON_SALT);
  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO mod_reports(reporter_actor,target_type,target_id,reason) VALUES(?,?,?,?)"
  ).bind(reporter, b.target_type, b.target_id, typeof b.reason === "string" ? b.reason.slice(0, 500) : null).run();
  // Re-judge on evidence. The number of reports is not read here at all.
  const verdict = await judgeContent(env, {
    actor: target.actor_id, body: target.body ?? "", handle: target.handle, title: target.title,
    excludeType: b.target_type, excludeId: b.target_id,
  });
  let state: ModState = target.mod_state;
  if (verdict.state !== "visible" && state === "visible") {
    await applyModState(env, b.target_type, b.target_id, verdict.state, verdict.reason);
    await recordJudgement(env, b.target_type, b.target_id, target.actor_id, verdict, "transition");
    state = verdict.state;
  } else {
    await recordJudgement(env, b.target_type, b.target_id, target.actor_id, verdict, "none");
  }
  return json({ ok: true, reported: (ins.meta?.changes ?? 0) > 0, state });
}

// POST /api/mod/appeal {target_type, target_id, message?} — the author only.
export async function appealContent(req: Request, env: Env) {
  const named = await readTarget(req, env);
  if (named instanceof Response) return named;
  const { b, target } = named;
  if (target.mod_state === "visible") return error(409, "this content is visible — nothing to appeal");
  const actor = await postActor(req, env);
  if (target.actor_id && actor !== target.actor_id) return error(403, "only the author can appeal");
  if (!(await allowWrite(env, req, "mod_appeal"))) return error(429, "slow down");
  const open = await env.DB.prepare(
    "SELECT id FROM mod_appeals WHERE target_type=? AND target_id=? AND status='open'"
  ).bind(b.target_type, b.target_id).first<{ id: number }>();
  if (open) return json({ ok: true, appeal_id: open.id, already_open: true });
  const message = typeof b.message === "string" ? b.message.slice(0, 1000) : null;
  const row = await env.DB.prepare(
    "INSERT INTO mod_appeals(target_type,target_id,actor_id,message) VALUES(?,?,?,?) RETURNING id"
  ).bind(b.target_type, b.target_id, actor, message).first<{ id: number }>();
  await env.DB.prepare(
    "INSERT INTO mod_actions(target_type,target_id,actor_id,action,evidence) VALUES(?,?,?,'appeal',?)"
  ).bind(b.target_type, b.target_id, actor, message).run();
  return json({ ok: true, appeal_id: row?.id, state: target.mod_state, reason: target.mod_reason }, { status: 201 });
}

// GET /api/mod/queue (Bearer ADMIN_TOKEN): held/removed items, open appeals,
// and metrics. Report counts are shown for triage only — they never scored.
export async function modQueue(req: Request, env: Env) {
  if (!(await adminOK(req, env))) return error(404, "not found");
  const items: any[] = [];
  for (const type of TYPES) {
    const bodyCol = type === "thread" ? "op_body" : "body";
    const table = type === "post" ? "posts" : type === "comment" ? "comments" : "threads";
    const rows = await env.DB.prepare(
      `SELECT id, ${bodyCol} AS body, actor_id, mod_state, mod_reason, created_at,
              (SELECT count(*) FROM mod_reports r WHERE r.target_type=? AND r.target_id=${table}.id) reports,
              (SELECT count(*) FROM mod_appeals a WHERE a.target_type=? AND a.target_id=${table}.id AND a.status='open') open_appeals
       FROM ${table} WHERE mod_state!='visible' ORDER BY created_at DESC LIMIT 100`
    ).bind(type, type).all<any>();
    for (const { id, ...r } of rows.results) items.push({ target_type: type, target_id: id, ...r, body: String(r.body ?? "").slice(0, 500) });
  }
  items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const appeals = await env.DB.prepare(
    "SELECT * FROM mod_appeals WHERE status='open' ORDER BY created_at DESC LIMIT 100"
  ).all<any>();
  const byStateReason = await env.DB.prepare(
    `SELECT mod_state, coalesce(mod_reason,'(none)') reason, count(*) c FROM (
       SELECT mod_state, mod_reason FROM posts UNION ALL
       SELECT mod_state, mod_reason FROM comments UNION ALL
       SELECT mod_state, mod_reason FROM threads
     ) GROUP BY mod_state, reason ORDER BY mod_state, c DESC`
  ).all<any>();
  const counts = await env.DB.prepare(
    `SELECT (SELECT count(*) FROM mod_reports) reports,
            (SELECT count(*) FROM mod_appeals WHERE status='open') open_appeals,
            (SELECT count(*) FROM mod_actors WHERE banned_until > datetime('now')) banned_actors,
            (SELECT count(*) FROM mod_actions WHERE action='ai_call' AND created_at >= date('now')) ai_calls_today`
  ).first<any>();
  return json({
    items: items.slice(0, 100),
    appeals: appeals.results,
    metrics: { by_state_reason: byStateReason.results, ...counts, ai_daily_max: Number(env.MOD_AI_DAILY_MAX) || 500 },
  });
}

// POST /api/mod/action (Bearer ADMIN_TOKEN)
// {action:'restore'|'remove', target_type, target_id, reason?}
// {action:'ban'|'unban', actor_id? | target_type+target_id, days?, reason?}
export async function modAction(req: Request, env: Env) {
  if (!(await adminOK(req, env))) return error(404, "not found");
  const b = await req.json<any>().catch(() => null);
  if (!b || !["restore", "remove", "ban", "unban"].includes(b.action)) return error(400, "need {action: restore|remove|ban|unban}");
  const reason = typeof b.reason === "string" ? b.reason.slice(0, 500) : null;

  if (b.action === "restore" || b.action === "remove") {
    if (!isType(b.target_type) || typeof b.target_id !== "string") return error(400, "need {target_type, target_id}");
    const target = await getTarget(env, b.target_type, b.target_id);
    if (!target) return error(404, "target not found");
    const state: ModState = b.action === "restore" ? "visible" : "removed";
    await applyModState(env, b.target_type, b.target_id, state, state === "visible" ? null : reason ?? "removed by admin");
    await env.DB.prepare(
      "UPDATE mod_appeals SET status=?, resolved_at=datetime('now') WHERE target_type=? AND target_id=? AND status='open'"
    ).bind(state === "visible" ? "restored" : "upheld", b.target_type, b.target_id).run();
    await env.DB.prepare(
      "INSERT INTO mod_actions(target_type,target_id,actor_id,action,reason) VALUES(?,?,?,'admin_' || ?,?)"
    ).bind(b.target_type, b.target_id, target.actor_id, b.action, reason).run();
    return json({ ok: true, target_type: b.target_type, target_id: b.target_id, state });
  }

  // ban / unban
  let actor: string | null = typeof b.actor_id === "string" ? b.actor_id : null;
  if (!actor && isType(b.target_type) && typeof b.target_id === "string")
    actor = (await getTarget(env, b.target_type, b.target_id))?.actor_id ?? null;
  if (!actor) return error(400, "need actor_id or a target with an author");
  const days = Math.min(Math.max(Number(b.days) || 30, 1), 365);
  const until = b.action === "ban" ? fmt(Date.now() + days * 86400_000) : null;
  await env.DB.prepare(
    `INSERT INTO mod_actors(actor_id,banned_until) VALUES(?,?)
     ON CONFLICT(actor_id) DO UPDATE SET banned_until=excluded.banned_until`
  ).bind(actor, until).run();
  await env.DB.prepare(
    "INSERT INTO mod_actions(target_type,target_id,actor_id,action,reason) VALUES(?,?,?,'admin_' || ?,?)"
  ).bind(isType(b.target_type) ? b.target_type : null, typeof b.target_id === "string" ? b.target_id : null, actor, b.action, reason).run();
  return json({ ok: true, actor_id: actor, banned_until: until });
}
