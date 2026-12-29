// Admin and appeal endpoints of the moderation policy: who may act, and what each action leaves behind.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";

beforeAll(() => seedTestDB(env.DB));

const AI = { run: async () => ({ response: JSON.stringify({ verdict: "allow", reason: "mock" }) }) };
const e = { ...env, AI, ADMIN_TOKEN: "adm-test" } as any;
const call = (p: string, init?: RequestInit, on = e) => worker.fetch(new Request("https://x" + p, init), on, {} as any);
const send = (anon: string, p: string, body: unknown, headers: Record<string, string> = {}) =>
  call(p, { method: "POST", headers: { "X-Anon-Id": anon, ...headers }, body: JSON.stringify(body) });
const admin = (body: unknown) => send("admin-browser", "/api/mod/action", body, { authorization: "Bearer adm-test" });
const post = async (anon: string, body: string) => ((await (await send(anon, "/api/threads/t1/posts", { body })).json()) as any).post.id as string;
const thread = async () => (await (await call("/api/threads/t1")).json()) as any;
const appealRow = (id: string) => env.DB.prepare("SELECT status FROM mod_appeals WHERE target_id=?").bind(id).all<any>().then((r) => r.results);

describe("POST /api/mod/action", () => {
  it("404 without the right bearer, or when no token is configured", async () => {
    const id = await post("auth-1", "A calm note on the tower logs from that evening.");
    const body = { action: "remove", target_type: "post", target_id: id };
    expect((await send("x", "/api/mod/action", body)).status).toBe(404);
    expect((await send("x", "/api/mod/action", body, { authorization: "Bearer wrong" })).status).toBe(404);
    const noToken = { ...e, ADMIN_TOKEN: undefined };
    const init = { method: "POST", headers: { authorization: "Bearer undefined" }, body: JSON.stringify(body) };
    expect((await call("/api/mod/action", init, noToken)).status).toBe(404);
    expect((await call("/api/mod/queue", { headers: { authorization: "Bearer undefined" } }, noToken)).status).toBe(404);
    expect((await thread()).posts.some((p: any) => p.id === id)).toBe(true);
  });

  it("rejects bad input", async () => {
    expect((await admin({ action: "delete_all" })).status).toBe(400);
    expect((await admin({ action: "remove", target_type: "record", target_id: "x" })).status).toBe(400);
    expect((await admin({ action: "remove", target_type: "post", target_id: "missing" })).status).toBe(404);
    expect((await admin({ action: "ban" })).status).toBe(400);
  });

  it("remove hides and uncounts the post, a repeat does not uncount twice, restore undoes it", async () => {
    const id = await post("rm-1", "Weather balloon launch times are listed in the annex.");
    const before = (await thread()).thread.reply_count;
    for (let i = 0; i < 2; i++) {
      expect(await (await admin({ action: "remove", target_type: "post", target_id: id, reason: "off topic" })).json()).toMatchObject({ ok: true, state: "removed" });
      const t = await thread();
      expect(t.posts.some((p: any) => p.id === id)).toBe(false);
      expect(t.thread.reply_count).toBe(before - 1);
    }
    expect((await env.DB.prepare("SELECT mod_reason FROM posts WHERE id=?").bind(id).first<any>()).mod_reason).toBe("off topic");
    await admin({ action: "restore", target_type: "post", target_id: id });
    const t = await thread();
    expect(t.posts.some((p: any) => p.id === id)).toBe(true);
    expect(t.thread.reply_count).toBe(before);
    const log = await env.DB.prepare("SELECT action FROM mod_actions WHERE target_id=? AND action LIKE 'admin_%' ORDER BY id").bind(id).all<any>();
    expect(log.results.map((r) => r.action)).toEqual(["admin_remove", "admin_remove", "admin_restore"]);
  });

  it("ban blocks the author's next post; days are clamped to 1–365", async () => {
    const id = await post("ban-1", "Radar plot attached to the second memo in the file.");
    const days = async (n: unknown) => {
      const r: any = await (await admin({ action: "ban", target_type: "post", target_id: id, days: n })).json();
      return Math.round((Date.parse(r.banned_until.replace(" ", "T") + "Z") - Date.now()) / 86400_000);
    };
    expect(await days(9999)).toBe(365);
    expect(await days(-5)).toBe(1);
    expect(await days(undefined)).toBe(30);
    expect((await send("ban-1", "/api/threads/t1/posts", { body: "Another calm remark." })).status).toBe(403);
    expect((await send("ban-2", "/api/threads/t1/posts", { body: "Someone else still posts." })).status).toBe(201);
  });
});

describe("POST /api/mod/appeal", () => {
  const removed = async (anon: string, body: string) => {
    const id = await post(anon, body);
    await admin({ action: "remove", target_type: "post", target_id: id });
    return id;
  };
  const appeal = (anon: string, id: string) => send(anon, "/api/mod/appeal", { target_type: "post", target_id: id, message: "please look again" });

  it("400 / 404 on a bad target, 409 when the content is visible", async () => {
    expect((await send("a", "/api/mod/appeal", { target_type: "record", target_id: "x" })).status).toBe(400);
    expect((await appeal("a", "missing")).status).toBe(404);
    expect((await appeal("vis-1", await post("vis-1", "The hangar photo was taken a year earlier."))).status).toBe(409);
  });

  it("a second appeal returns the open one instead of adding a row", async () => {
    const id = await removed("ap-1", "Two pilots gave matching headings in the transcript.");
    const first: any = await (await appeal("ap-1", id)).json();
    expect(await (await appeal("ap-1", id)).json()).toEqual({ ok: true, appeal_id: first.appeal_id, already_open: true });
    expect(await appealRow(id)).toEqual([{ status: "open" }]);
  });

  it("removing again upholds the appeal, so it leaves the queue", async () => {
    const id = await removed("ap-2", "Sensor operators flagged the contact at dawn.");
    await appeal("ap-2", id);
    await admin({ action: "remove", target_type: "post", target_id: id });
    expect(await appealRow(id)).toEqual([{ status: "upheld" }]);
    const q: any = await (await call("/api/mod/queue", { headers: { authorization: "Bearer adm-test" } })).json();
    expect(q.appeals.some((a: any) => a.target_id === id)).toBe(false);
    expect(q.items.find((i: any) => i.target_id === id)).toMatchObject({ target_type: "post", mod_state: "removed", open_appeals: 0 });
  });
});
