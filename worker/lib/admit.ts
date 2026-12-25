// The one admission step before a post, comment or thread is judged: who is writing, are they paused,
// are they over the rate limit. Returns the actor id, or the Response that refuses the write.
import type { Env } from "../env";
import { json, error } from "./json";
import { postActor } from "./anon";
import { bannedUntil } from "./moderation";
import { allowWrite } from "./ratelimit";

export async function admitWrite(req: Request, env: Env, kind: "post" | "comment" | "thread") {
  const actor = await postActor(req, env);
  const banned = await bannedUntil(env, actor);
  if (banned) return json({ error: "posting is paused for this browser after repeat severe violations", moderation: { state: "banned", banned_until: banned, appeal: "POST /api/mod/appeal" } }, { status: 403 });
  if (!(await allowWrite(env, req, kind))) return error(429, "slow down — too many posts");
  return actor;
}
