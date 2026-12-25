import type { Env } from "../env";
import { json, error } from "../lib/json";
import { stanceOK } from "../lib/db";
import { newId, newNo, postActor } from "../lib/anon";
import { autoFollow, later } from "../lib/follows";
import { pushActivity } from "../lib/push";
import { allowWrite } from "../lib/ratelimit";
import { readBody, putImages, splitKeys, uploadUrl, uploadUrls } from "../lib/upload";
import { subscribeReply, notifyQuoted, validNotifyEmail } from "../lib/replyNotify";
import { bannedUntil, judgeContent, moderationNotice, recordJudgement } from "../lib/moderation";

export async function createPost(req: Request, env: Env, p: Record<string, string>, ctx?: ExecutionContext) {
  const { b, images } = await readBody(req);
  const body = typeof b.body === "string" ? b.body.trim() : "";
  if (!body) return error(400, "empty body");
  const actor = await postActor(req, env);
  const banned = await bannedUntil(env, actor);
  if (banned) return json({ error: "posting is paused for this browser after repeat severe violations", moderation: { state: "banned", banned_until: banned, appeal: "POST /api/mod/appeal" } }, { status: 403 });
  if (!(await allowWrite(env, req, "post"))) return error(429, "slow down — too many posts");
  const t = await env.DB.prepare("SELECT mod_state FROM threads WHERE id=?").bind(p.id).first<{ mod_state: string }>();
  if (!t || t.mod_state !== "visible") return error(404, "thread not found");
  const op = await env.DB.prepare("SELECT actor_id FROM posts WHERE thread_id=? AND is_op=1").bind(p.id).first<{ actor_id: string | null }>();
  const id = newId();
  const no = newNo();
  const stance = stanceOK(b.stance);
  const handle = String(b.handle ?? "").trim() || null;
  const src = b.source_record_id || null;
  // Opt-in reply notifications: the poster gave an email in the composer.
  // Anonymous posters (no email) get no notification — nothing to send to.
  const notifyEmail = validNotifyEmail(b.notify_email);
  // Moderation judge: held/removed posts are still inserted (evidence +
  // appeal) but never counted, notified, or read back. Removed = no image
  // storage either. Criteria: dawn-ai internal/realufo/moderation-policy.md.
  const verdict = await judgeContent(env, { actor, body, handle });
  const visible = verdict.state === "visible";
  const keys = verdict.state === "removed" ? [] : await putImages(env, images);
  if (keys instanceof Response) return keys;
  const { first: imageKey, rest: imageKeys } = splitKeys(keys);
  const imgKind = imageKey ? "upload" : null;
  const created_at = new Date().toISOString().slice(0, 19).replace("T", " ");
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO posts(id,no,thread_id,body,handle,stance,votes,source_record_id,image_r2_key,extra_images,image_kind,is_op,created_at,actor_id,mod_state,mod_reason) VALUES(?,?,?,?,?,?,0,?,?,?,?,0,?,?,?,?)`
    ).bind(id, no, p.id, body, handle, stance, src, imageKey, imageKeys, imgKind, created_at, actor, verdict.state, verdict.reason),
    ...(visible
      ? [env.DB.prepare("UPDATE threads SET reply_count=reply_count+1, img_count=img_count+? WHERE id=?").bind(keys.length, p.id)]
      : []),
  ]);
  await recordJudgement(env, "post", id, actor, verdict, "write");
  await autoFollow(env, actor, "thread", p.id);
  if (visible) await later(ctx, pushActivity(env, "thread", p.id, actor, body));
  if (notifyEmail) await subscribeReply(env, id, notifyEmail);
  // Direct quote-replies (>>No) to subscribed posts trigger one email each.
  // waitUntil: failures are swallowed inside notifyQuoted.
  if (visible) {
    const thread = await env.DB.prepare("SELECT title FROM threads WHERE id=?").bind(p.id).first<{ title: string }>();
    await later(ctx, notifyQuoted(env, p.id, thread?.title ?? "a thread", { no, body, actor_id: actor, notifyEmail }));
  }
  return json(
    {
      post: {
        id,
        no,
        thread_id: p.id,
        body,
        handle,
        stance,
        votes: 0,
        source_record_id: src,
        image_kind: imgKind,
        image_label: null,
        image_url: uploadUrl(env, imageKey),
        image_urls: uploadUrls(env, imageKey, imageKeys),
        isOp: false,
        byOp: !!actor && actor === op?.actor_id,
        created_at,
        ago: "now",
        mod_state: verdict.state,
      },
      moderation: moderationNotice(verdict, "post", id),
    },
    { status: 201 }
  );
}
