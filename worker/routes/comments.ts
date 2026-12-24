import type { Env } from "../env";
import { json, error } from "../lib/json";
import { relAgo, stanceOK } from "../lib/db";
import { newId, newNo, postActor } from "../lib/anon";
import { autoFollow, later } from "../lib/follows";
import { pushActivity } from "../lib/push";
import { allowWrite } from "../lib/ratelimit";
import { readBody, putImages, splitKeys, uploadUrl, uploadUrls } from "../lib/upload";
import { bannedUntil, judgeContent, moderationNotice, recordJudgement } from "../lib/moderation";

// A comment targets either a record (record_id) or a cold case (case_slug);
// both surfaces share one shape. Column names are fixed literals, never input.
type Target = { col: "record_id" | "case_slug"; kind: "record" | "case"; id: string; exists: string; missing: string };
const recordT = (id: string): Target => ({ col: "record_id", kind: "record", id, exists: "SELECT 1 FROM records WHERE id=?", missing: "record not found" });
const caseT = (id: string): Target => ({ col: "case_slug", kind: "case", id, exists: "SELECT 1 FROM cases WHERE slug=?", missing: "case not found" });

const view = (env: Env, c: any) => {
  const { image_r2_key, extra_images, ...rest } = c;
  return {
    ...rest,
    ago: relAgo(c.created_at),
    handleShow: c.handle ? "!" + c.handle : null,
    image_url: uploadUrl(env, image_r2_key),
    image_urls: uploadUrls(env, image_r2_key, extra_images ?? null),
  };
};

async function list(env: Env, t: Target) {
  const r = await env.DB.prepare(
    `SELECT id,no,body,handle,stance,votes,image_r2_key,extra_images,created_at FROM comments WHERE ${t.col}=? AND mod_state='visible' ORDER BY created_at DESC`
  )
    .bind(t.id)
    .all<any>();
  return json({ comments: r.results.map((c) => view(env, c)) });
}

async function create(req: Request, env: Env, t: Target, ctx?: ExecutionContext) {
  const { b, images } = await readBody(req);
  const body = typeof b.body === "string" ? b.body.trim() : "";
  if (!body) return error(400, "empty body");
  const actor = await postActor(req, env);
  const banned = await bannedUntil(env, actor);
  if (banned) return json({ error: "posting is paused for this browser after repeat severe violations", moderation: { state: "banned", banned_until: banned, appeal: "POST /api/mod/appeal" } }, { status: 403 });
  if (!(await allowWrite(env, req, "comment"))) return error(429, "slow down — too many posts");
  if (!(await env.DB.prepare(t.exists).bind(t.id).first())) return error(404, t.missing);
  const handle = String(b.handle ?? "").trim() || null;
  const verdict = await judgeContent(env, { actor, body, handle });
  const keys = verdict.state === "removed" ? [] : await putImages(env, images);
  if (keys instanceof Response) return keys;
  const { first: image_r2_key, rest: extra_images } = splitKeys(keys);
  const id = newId();
  const no = newNo();
  const stance = stanceOK(b.stance);
  const created_at = new Date().toISOString().slice(0, 19).replace("T", " ");
  await env.DB.prepare(`INSERT INTO comments(id,no,${t.col},body,handle,stance,votes,image_r2_key,extra_images,created_at,actor_id,mod_state,mod_reason) VALUES(?,?,?,?,?,?,0,?,?,?,?,?,?)`)
    .bind(id, no, t.id, body, handle, stance, image_r2_key, extra_images, created_at, actor, verdict.state, verdict.reason)
    .run();
  await recordJudgement(env, "comment", id, actor, verdict, "write");
  await autoFollow(env, actor, t.kind, t.id);
  if (verdict.state === "visible") await later(ctx, pushActivity(env, t.kind, t.id, actor, body));
  return json(
    { comment: view(env, { id, no, body, handle, stance, votes: 0, image_r2_key, extra_images, created_at, mod_state: verdict.state }), moderation: moderationNotice(verdict, "comment", id) },
    { status: 201 }
  );
}

export const listComments = (_req: Request, env: Env, p: Record<string, string>) => list(env, recordT(p.id));
export const addComment = (req: Request, env: Env, p: Record<string, string>, ctx?: ExecutionContext) => create(req, env, recordT(p.id), ctx);
export const listCaseComments = (_req: Request, env: Env, p: Record<string, string>) => list(env, caseT(p.slug));
export const addCaseComment = (req: Request, env: Env, p: Record<string, string>, ctx?: ExecutionContext) => create(req, env, caseT(p.slug), ctx);
