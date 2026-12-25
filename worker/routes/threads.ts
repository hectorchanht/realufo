import type { Env } from "../env";
import { json, error } from "../lib/json";
import { relAgo, stanceOK, thumbSql, THREAD_THUMB_COLS } from "../lib/db";
import { newId, newNo, postActor } from "../lib/anon";
import { autoFollow } from "../lib/follows";
import { subscribeReply, validNotifyEmail } from "../lib/replyNotify";
import { allowWrite } from "../lib/ratelimit";
import { readBody, putImages, splitKeys, uploadUrl, uploadUrls, UPLOAD_NAME_RE, withThreadThumb } from "../lib/upload";
import { bannedUntil, judgeContent, moderationNotice, recordJudgement } from "../lib/moderation";

export async function getThread(_req: Request, env: Env, p: Record<string, string>) {
  const thread = await env.DB.prepare(
    `SELECT t.*, b.slug boardSlug, b.accent accent FROM threads t JOIN boards b ON b.id=t.board_id WHERE t.id=?`
  )
    .bind(p.id)
    .first<any>();
  if (!thread || thread.mod_state !== "visible") return error(404, "thread not found");
  delete thread.actor_id; delete thread.mod_state; delete thread.mod_reason;
  thread.tags = JSON.parse(thread.tags || "[]");
  thread.ago = relAgo(thread.created_at);
  const sourceRecord = thread.source_record_id
    ? await env.DB.prepare(
        `SELECT id,agency,title,kind,${thumbSql("records.id")} thumb FROM records WHERE id=?`
      )
        .bind(thread.source_record_id)
        .first()
    : null;
  const sourceCase = thread.case_slug
    ? await env.DB.prepare("SELECT slug,name,accent FROM cases WHERE slug=?").bind(thread.case_slug).first()
    : null;
  const rows = await env.DB.prepare("SELECT * FROM posts WHERE thread_id=? AND mod_state='visible' ORDER BY is_op DESC, created_at ASC")
    .bind(p.id)
    .all<any>();
  // byOp: a reply posted from the OP's browser. actor_id itself stays server-side.
  const opActor = rows.results.find((x) => x.is_op)?.actor_id;
  const posts = rows.results.map(({ actor_id, extra_images, mod_state, mod_reason, ...x }) => ({
    ...x,
    isOp: !!x.is_op,
    byOp: !x.is_op && !!opActor && actor_id === opActor,
    ago: relAgo(x.created_at),
    handleShow: x.handle ? "!" + x.handle : null,
    image_url: uploadUrl(env, x.image_r2_key),
    image_urls: uploadUrls(env, x.image_r2_key, extra_images ?? null),
    reply_to: JSON.parse(x.reply_to || "[]"),
  }));
  return json({ thread, sourceRecord, sourceCase, posts });
}

// Global search: title/OP or any reply contains q (case-insensitive, LIKE
// wildcards escaped). ponytail: full LIKE scan, fine at board scale; move to
// FTS5 if threads/posts grow into the 100k range.
export async function searchThreads(req: Request, env: Env) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase();
  if (q.length < 2) return json({ threads: [] });
  const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  const t = await env.DB.prepare(
    `SELECT t.*, b.slug boardSlug, b.accent accent, ${THREAD_THUMB_COLS} FROM threads t JOIN boards b ON b.id=t.board_id
     WHERE t.mod_state='visible' AND (lower(coalesce(t.title,'')||' '||coalesce(t.op_body,'')) LIKE ?1 ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM posts p WHERE p.thread_id=t.id AND p.mod_state='visible' AND lower(p.body) LIKE ?1 ESCAPE '\\'))
     ORDER BY t.created_at DESC LIMIT 50`
  )
    .bind(like)
    .all<any>();
  return json({ threads: t.results.map((x) => { const { actor_id, mod_state, mod_reason, ...rest } = x; return { ...withThreadThumb(env, rest), ago: relAgo(x.created_at), tags: JSON.parse(x.tags || "[]") }; }) });
}

export async function createThread(req: Request, env: Env) {
  const { b, images } = await readBody(req);
  const op_body = typeof b.op_body === "string" ? b.op_body.trim() : "";
  if (!op_body) return error(400, "empty body");
  const actor = await postActor(req, env);
  const banned = await bannedUntil(env, actor);
  if (banned) return json({ error: "posting is paused for this browser after repeat severe violations", moderation: { state: "banned", banned_until: banned, appeal: "POST /api/mod/appeal" } }, { status: 403 });
  if (!(await allowWrite(env, req, "thread"))) return error(429, "slow down — too many posts");
  const board = b.board || "uap";
  const boardRow = await env.DB.prepare("SELECT slug, accent FROM boards WHERE id=?").bind(board).first<any>();
  if (!boardRow) return error(400, "unknown board");
  const src = b.source_record_id || null;
  const caseSlug = b.case_slug || null;
  const title = (String(b.title ?? "").trim() || op_body.split("\n")[0].slice(0, 70) || "Untitled thread").slice(0, 120);
  const id = "ut_" + newId();
  const no = newNo();
  const stance = stanceOK(b.stance);
  const handle = String(b.handle ?? "").trim() || null;
  const opId = newId();
  // Judge before storing anything; a removed thread uploads no images (held
  // keeps them as evidence for appeal/restore). dawn-ai internal/realufo/moderation-policy.md
  const verdict = await judgeContent(env, { actor, body: op_body, handle, title });
  let keys = verdict.state === "removed" ? [] : await putImages(env, images);
  if (keys instanceof Response) return keys;
  if (keys.length === 0 && verdict.state !== "removed" && typeof b.image_ref === "string" && UPLOAD_NAME_RE.test(b.image_ref)) {
    // Promoting a comment: reuse its already-uploaded image instead of re-uploading.
    const key = "uploads/" + b.image_ref;
    if (await env.MEDIA.head(key)) keys = [key];
  }
  const { first: imageKey, rest: imageKeys } = splitKeys(keys);
  const created_at = new Date().toISOString().slice(0, 19).replace("T", " ");
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO threads(id,no,board_id,title,stance,op_body,op_handle,op_id,tags,votes,reply_count,img_count,source_record_id,case_slug,hot,created_at,actor_id,mod_state,mod_reason) VALUES(?,?,?,?,?,?,?,?,'[]',0,0,?,?,?,0,?,?,?,?)`
    ).bind(id, no, board, title, stance, op_body, handle, opId, keys.length, src, caseSlug, created_at, actor, verdict.state, verdict.reason),
    env.DB.prepare(
      `INSERT INTO posts(id,no,thread_id,body,handle,stance,votes,source_record_id,image_r2_key,extra_images,image_kind,is_op,created_at,actor_id,mod_state,mod_reason) VALUES(?,?,?,?,?,?,0,?,?,?,?,1,?,?,?,?)`
    ).bind(opId, no, id, op_body, handle, stance, src, imageKey, imageKeys, imageKey && "upload", created_at, actor, verdict.state, verdict.reason),
  ]);
  await recordJudgement(env, "thread", id, actor, verdict, "write");
  await autoFollow(env, actor, "thread", id);
  // OP opted into reply notifications with an email in the composer.
  const opNotifyEmail = validNotifyEmail(b.notify_email);
  if (opNotifyEmail) await subscribeReply(env, opId, opNotifyEmail);
  return json(
    {
      thread: {
        id,
        no,
        board_id: board,
        boardSlug: boardRow.slug,
        accent: boardRow.accent,
        title,
        stance,
        op_body,
        op_handle: handle,
        op_id: opId,
        tags: [],
        votes: 0,
        reply_count: 0,
        img_count: keys.length,
        mod_state: verdict.state,
        source_record_id: src,
        created_at,
        ago: "now",
      },
      moderation: moderationNotice(verdict, "thread", id),
    },
    { status: 201 }
  );
}
