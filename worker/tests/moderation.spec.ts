import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";

// Hector 2026-12-24: AI mod does justice; report count NEVER blocks; block
// only for real bad behaviour. These tests pin that, plus the judge's states.
beforeAll(() => seedTestDB(env.DB));

const aiHold = { run: async () => ({ response: JSON.stringify({ verdict: "hold", reason: "mock hold" }) }) };
const aiAllow = { run: async () => ({ response: JSON.stringify({ verdict: "allow", reason: "mock allow" }) }) };
const aiDown = { run: async () => { throw new Error("ai down"); } };
const E = (ai: any = aiHold, extra: Record<string, unknown> = {}) =>
  ({ ...env, AI: ai, ADMIN_TOKEN: "adm-test", ...extra }) as any;

const call = (e: any, p: string, init?: RequestInit) => worker.fetch(new Request("https://x" + p, init), e, {} as any);
const postAs = (e: any, anon: string, p: string, body: any, headers: Record<string, string> = {}) =>
  call(e, p, { method: "POST", headers: { "X-Anon-Id": anon, ...headers }, body: JSON.stringify(body) });
const post = (e: any, anon: string, body: string, extra: any = {}) =>
  postAs(e, anon, "/api/threads/t1/posts", { body, ...extra });
const threadBodies = async (e: any, id = "t1") => {
  const j: any = await (await call(e, `/api/threads/${id}`)).json();
  return j.posts?.map((p: any) => p.body) ?? [];
};

describe("moderation: justice rule", () => {
  it("many reports on an innocent post never block it (report count is not scored)", async () => {
    const e = E();
    const body = "The Kaikoura lights case still has no convincing mundane explanation, in my view.";
    const r: any = await (await post(e, "innocent-author", body)).json();
    expect(r.moderation.state).toBe("visible");
    const id = r.post.id;
    for (let i = 0; i < 12; i++) {
      const rep: any = await (await postAs(e, `reporter-${i}`, "/api/mod/report", { target_type: "post", target_id: id, reason: "spam!!" })).json();
      expect(rep).toMatchObject({ ok: true, reported: true, state: "visible" });
    }
    // Same reporter again: unique reporter+target, still no effect.
    const dup: any = await (await postAs(e, "reporter-0", "/api/mod/report", { target_type: "post", target_id: id })).json();
    expect(dup.reported).toBe(false);
    expect(dup.state).toBe("visible");
    const n = await env.DB.prepare("SELECT count(*) c FROM mod_reports WHERE target_id=?").bind(id).first<any>();
    expect(n.c).toBe(12);
    expect(await threadBodies(e)).toContain(body);
  });

  it("spam link flood is held, invisible, and uncounted", async () => {
    const e = E();
    const before: any = await (await call(e, "/api/threads/t1")).json();
    const body = "BUY NOW discount code check out my shop http://a.example.com http://b.example.com http://c.example.com http://d.example.com http://e.example.com http://f.example.com";
    const r = await post(e, "spammer-1", body);
    const j: any = await r.json();
    expect(r.status).toBe(201);
    expect(j.moderation.state).toBe("held");
    expect(j.moderation.reason).toBeTruthy();
    expect(j.moderation.appeal).toContain("/api/mod/appeal");
    expect(await threadBodies(e)).not.toContain(body);
    const after: any = await (await call(e, "/api/threads/t1")).json();
    expect(after.thread.reply_count).toBe(before.thread.reply_count);
  });

  it("threats and doxxing are removed outright, no AI needed", async () => {
    const e = E(aiDown); // severe rules must not depend on the AI being up
    const threat = "I will kill you if you post in this thread again, watch out.";
    const j1: any = await (await post(e, "threat-1", threat)).json();
    expect(j1.moderation.state).toBe("removed");
    const doxx = "Everyone should know her home address is 123 Example Street, go visit.";
    const j2: any = await (await post(e, "doxx-1", doxx)).json();
    expect(j2.moderation.state).toBe("removed");
    const bodies = await threadBodies(e);
    expect(bodies).not.toContain(threat);
    expect(bodies).not.toContain(doxx);
  });

  it("duplicate flood: the repeat is held", async () => {
    const e = E();
    const body = "Identical announcement about the harbour lights viewing party this Friday evening everyone.";
    const first: any = await (await post(e, "dup-1", body)).json();
    expect(first.moderation.state).toBe("visible");
    const second: any = await (await post(e, "dup-1", body)).json();
    expect(second.moderation.state).toBe("held");
    const bodies = await threadBodies(e);
    expect(bodies.filter((b: string) => b === body)).toHaveLength(1);
  });

  it("appeal by the author + admin restore makes it visible and counted", async () => {
    const e = E();
    const body = "check out my channel subscribe to my videos http://a.example.com http://b.example.com http://c.example.com http://d.example.com";
    const j: any = await (await post(e, "appealer-1", body)).json();
    expect(j.moderation.state).toBe("held");
    const id = j.post.id;
    // Someone else cannot appeal it.
    expect((await postAs(e, "not-the-author", "/api/mod/appeal", { target_type: "post", target_id: id, message: "free it" })).status).toBe(403);
    const appeal = await postAs(e, "appealer-1", "/api/mod/appeal", { target_type: "post", target_id: id, message: "it is my own sighting footage" });
    expect(appeal.status).toBe(201);
    // Queue is admin-only (404 without the bearer, job.ts pattern).
    expect((await call(e, "/api/mod/queue")).status).toBe(404);
    const q: any = await (await call(e, "/api/mod/queue", { headers: { authorization: "Bearer adm-test" } })).json();
    expect(q.items.some((i: any) => i.target_id === id && i.open_appeals === 1)).toBe(true);
    expect(q.metrics.open_appeals).toBeGreaterThanOrEqual(1);
    expect(q.metrics.by_state_reason.length).toBeGreaterThan(0);
    const before: any = await (await call(e, "/api/threads/t1")).json();
    const act: any = await (await call(e, "/api/mod/action", {
      method: "POST", headers: { authorization: "Bearer adm-test" },
      body: JSON.stringify({ action: "restore", target_type: "post", target_id: id }),
    })).json();
    expect(act).toMatchObject({ ok: true, state: "visible" });
    expect(await threadBodies(e)).toContain(body);
    const after: any = await (await call(e, "/api/threads/t1")).json();
    expect(after.thread.reply_count).toBe(before.thread.reply_count + 1);
    const open = await env.DB.prepare("SELECT count(*) c FROM mod_appeals WHERE target_id=? AND status='open'").bind(id).first<any>();
    expect(open.c).toBe(0);
  });

  it("repeat severe strikes ban the actor; admin unban restores posting", async () => {
    const e = E();
    const a: any = await (await post(e, "repeat-severe", "I will kill you, first warning to everyone here.")).json();
    expect(a.moderation.state).toBe("removed");
    // One severe strike is not a ban.
    const okPost: any = await (await post(e, "repeat-severe", "Anyway, back to the radar data from that night.")).json();
    expect(okPost.moderation.state).toBe("visible");
    const b: any = await (await post(e, "repeat-severe", "I will shoot you if you keep arguing with me.")).json();
    expect(b.moderation.state).toBe("removed");
    const blocked = await post(e, "repeat-severe", "A perfectly innocent comment about balloons.");
    expect(blocked.status).toBe(403);
    const bj: any = await blocked.json();
    expect(bj.moderation.state).toBe("banned");
    expect(bj.moderation.banned_until).toBeTruthy();
    // Admin unbans via the target (actor hash never leaves the server).
    const unban: any = await (await call(e, "/api/mod/action", {
      method: "POST", headers: { authorization: "Bearer adm-test" },
      body: JSON.stringify({ action: "unban", target_type: "post", target_id: b.post.id }),
    })).json();
    expect(unban.ok).toBe(true);
    expect(unban.banned_until).toBeNull();
    const after: any = await (await post(e, "repeat-severe", "Sorry. Discussing the case calmly now.")).json();
    expect(after.moderation.state).toBe("visible");
  });

  it("established good history raises the hold threshold; severe still removes", async () => {
    const e = E();
    const notes = [
      "Harbour lights drifted slowly eastward above the water tonight.",
      "Radar returns matched the visual report from the fishing boat.",
      "Archived memo mentions a silent triangular object near the base.",
      "Witness described amber orbs hovering over the reservoir dam.",
      "Flight logs show no scheduled traffic in that corridor then.",
      "Sonar crew recorded an unknown contact beneath the surface.",
      "Photograph metadata aligns with the stated date and location.",
      "Declassified cable references unidentified aerial phenomena briefings.",
      "Meteorological balloon explanation fails against the wind data.",
      "Multiple pilots reported the same glowing formation independently.",
      "Ground sensors triangulated something moving against the wind.",
    ];
    const ids: string[] = [];
    for (const n of notes) {
      const j: any = await (await post(e, "good-actor", n)).json();
      expect(j.moderation.state).toBe("visible");
      ids.push(j.post.id);
    }
    // History, not a burst: age those writes out of the velocity window.
    await env.DB.prepare(`UPDATE posts SET created_at=datetime('now','-1 day') WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).run();
    // Impersonation handle scores 60: a new actor holds, a good-history
    // actor (threshold 70) stays visible.
    const borderline = "Sharing the archive link everyone asked about in the other thread.";
    const goodJ: any = await (await post(e, "good-actor", borderline, { handle: "admin" })).json();
    expect(goodJ.moderation.state).toBe("visible");
    const newJ: any = await (await post(e, "new-actor-x", "Another note about the archive link from yesterday.", { handle: "admin" })).json();
    expect(newJ.moderation.state).toBe("held");
    // Good history never exempts severe behaviour.
    const sev: any = await (await post(e, "good-actor", "I will kill you for doubting my sighting report.")).json();
    expect(sev.moderation.state).toBe("removed");
  });

  it("AI allow clears the borderline band and the verdict is cached", async () => {
    const e = E(aiAllow);
    const body = "My own footage and channel notes are linked for anyone reviewing the case.";
    const j: any = await (await post(e, "ai-clear-1", body, { handle: "moderator" })).json();
    expect(j.moderation.state).toBe("visible");
    const calls = await env.DB.prepare("SELECT count(*) c FROM mod_actions WHERE action='ai_call'").first<any>();
    const cache = await env.DB.prepare("SELECT count(*) c FROM mod_verdict_cache").first<any>();
    expect(cache.c).toBeGreaterThanOrEqual(1);
    // Same body from another browser: cache hit, no second model call for it.
    const before = calls.c;
    await post(e, "ai-clear-2", body, { handle: "moderator" });
    const after = await env.DB.prepare("SELECT count(*) c FROM mod_actions WHERE action='ai_call'").first<any>();
    expect(after.c).toBe(before);
  });

  it("held thread and held comment are invisible on read surfaces", async () => {
    const e = E();
    const spam = "BUY NOW discount code http://g.example.com http://h.example.com http://i.example.com http://j.example.com";
    const t: any = await (await postAs(e, "spam-thread-1", "/api/threads", { board: "uap", title: "dealz", op_body: spam })).json();
    expect(t.moderation.state).toBe("held");
    expect((await call(e, `/api/threads/${t.thread.id}`)).status).toBe(404);
    const board: any = await (await call(e, "/api/boards/uap/threads")).json();
    expect(board.threads.some((x: any) => x.id === t.thread.id)).toBe(false);
    const search: any = await (await call(e, "/api/threads?q=discount%20code")).json();
    expect(search.threads.some((x: any) => x.id === t.thread.id)).toBe(false);

    const c: any = await (await postAs(e, "spam-comment-1", "/api/records/CIA-UAP-017/comments", { body: spam })).json();
    expect(c.moderation.state).toBe("held");
    const list: any = await (await call(e, "/api/records/CIA-UAP-017/comments")).json();
    expect(list.comments.some((x: any) => x.body === spam)).toBe(false);
  });
});
