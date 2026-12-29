// Email alerts: double opt-in, one-click unsubscribe, and the new-file digest cron.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { emailNewFiles } from "../lib/email";
import { getState, setState } from "../lib/push";

beforeAll(() => seedTestDB(env.DB));

const E = (extra: Record<string, unknown> = {}) => ({ ...env, RESEND_API_KEY: "re_test", ...extra }) as any;
const call = (p: string, init?: RequestInit, e = E()) => worker.fetch(new Request("https://x" + p, init), e, {} as any);
const subscribe = (body: unknown, e = E(), anon = crypto.randomUUID()) =>
  call("/api/email/subscribe", { method: "POST", headers: { "X-Anon-Id": anon }, body: typeof body === "string" ? body : JSON.stringify(body) }, e);
const row = (email: string) => env.DB.prepare("SELECT status, token FROM email_subscribers WHERE email=?").bind(email).first<any>();
const add = (email: string, status: string, token: string) =>
  env.DB.prepare("INSERT INTO email_subscribers(email, status, token) VALUES(?,?,?)").bind(email, status, token).run();

let mails: any[] = [];
let resendStatus = 200;
beforeEach(async () => {
  for (const t of ["email_subscribers", "reply_subs", "push_state"]) await env.DB.prepare(`DELETE FROM ${t}`).run();
  mails = [];
  resendStatus = 200;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    if (String(u) !== "https://api.resend.com/emails") throw new Error("unexpected fetch " + u);
    mails.push(JSON.parse(init.body));
    return new Response("{}", { status: resendStatus });
  });
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/email/subscribe", () => {
  it("saves a pending row and mails that row's confirm link to the normalised address", async () => {
    const r = await subscribe({ email: "  Reader@Example.COM " });
    expect(await r.json()).toEqual({ ok: true, sent: true });
    const s = await row("reader@example.com");
    expect(s.status).toBe("pending");
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toEqual(["reader@example.com"]);
    expect(mails[0].html).toContain(`/api/email/confirm?token=${s.token}`);
    expect(mails[0].text).toContain(`/api/email/confirm?token=${s.token}`);
  });

  it("400 on a bad address or a non-JSON body; nothing saved or sent", async () => {
    for (const b of [{ email: "nope" }, { email: "a b@example.com" }, {}, "not json"]) expect((await subscribe(b)).status).toBe(400);
    expect(mails).toEqual([]);
    expect((await env.DB.prepare("SELECT count(*) c FROM email_subscribers").first<any>()).c).toBe(0);
  });

  it("503 while email is off", async () => {
    expect((await subscribe({ email: "a@example.com" }, E({ RESEND_API_KEY: undefined }))).status).toBe(503);
  });

  it("429 after the write limit", async () => {
    const e = E({ RATE_MAX: "1" });
    expect((await subscribe({ email: "a@example.com" }, e, "flood")).status).toBe(200);
    expect((await subscribe({ email: "b@example.com" }, e, "flood")).status).toBe(429);
    expect(mails).toHaveLength(1);
  });

  it("a confirmed address is not mailed again and keeps its token", async () => {
    await add("on@example.com", "confirmed", "tok-on");
    expect(await (await subscribe({ email: "on@example.com" })).json()).toEqual({ ok: true, already: true });
    expect(mails).toEqual([]);
    expect(await row("on@example.com")).toEqual({ status: "confirmed", token: "tok-on" });
  });

  it("an unsubscribed address goes back to pending with a new token (opt-in again, not switched on)", async () => {
    await add("back@example.com", "unsubscribed", "tok-old");
    await subscribe({ email: "back@example.com" });
    const s = await row("back@example.com");
    expect(s.status).toBe("pending");
    expect(s.token).not.toBe("tok-old");
  });

  it("reports sent:false when Resend refuses, and keeps the pending row", async () => {
    resendStatus = 403;
    expect(await (await subscribe({ email: "later@example.com" })).json()).toEqual({ ok: true, sent: false });
    expect((await row("later@example.com")).status).toBe("pending");
  });
});

describe("confirm and unsubscribe links", () => {
  it("confirm turns on only the token's address", async () => {
    await add("a@example.com", "pending", "tok-a");
    await add("b@example.com", "pending", "tok-b");
    const r = await call("/api/email/confirm?token=tok-a");
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(await r.text()).toContain("Alerts on");
    expect((await row("a@example.com")).status).toBe("confirmed");
    expect((await row("b@example.com")).status).toBe("pending");
  });

  it("an unknown or missing token changes nothing", async () => {
    await add("a@example.com", "pending", "tok-a");
    expect(await (await call("/api/email/confirm?token=nope")).text()).toContain("Link expired");
    expect(await (await call("/api/email/confirm")).text()).toContain("Link expired");
    expect(await (await call("/api/email/unsubscribe?token=nope")).text()).toContain("This link is invalid.");
    expect((await row("a@example.com")).status).toBe("pending");
  });

  it("unsubscribe stops only the token's address", async () => {
    await add("a@example.com", "confirmed", "tok-a");
    await add("b@example.com", "confirmed", "tok-b");
    expect(await (await call("/api/email/unsubscribe?token=tok-a")).text()).toContain("a@example.com");
    expect((await row("a@example.com")).status).toBe("unsubscribed");
    expect((await row("b@example.com")).status).toBe("confirmed");
  });

  // BUG (2026-12-29, not fixed here): the token survives unsubscribe, so opening the old confirm link again
  // (a mail scanner is enough) turns alerts back on. Drop .fails together with the fix.
  it.fails("an old confirm link does not undo an unsubscribe", async () => {
    await add("a@example.com", "pending", "tok-a");
    await call("/api/email/confirm?token=tok-a");
    await call("/api/email/unsubscribe?token=tok-a");
    await call("/api/email/confirm?token=tok-a");
    expect((await row("a@example.com")).status).toBe("unsubscribed");
  });

  it("the address is escaped in the result page", async () => {
    await add("<img/src=x>@example.com", "pending", "tok-x");
    const html = await (await call("/api/email/confirm?token=tok-x")).text();
    expect(html).toContain("&lt;img/src=x&gt;");
    expect(html).not.toContain("<img");
  });
});

describe("emailNewFiles (cron digest)", () => {
  const NOW = "2099-01-02 00:00:00";
  const setRecords = async (n: number) => {
    await env.DB.prepare("UPDATE records SET created_at='2020-01-01 00:00:00'").run();
    await env.DB.prepare("UPDATE records SET created_at=? WHERE id IN (SELECT id FROM records WHERE status='live' ORDER BY id LIMIT ?)").bind(NOW, n).run();
    return (await env.DB.prepare("SELECT id FROM records WHERE created_at=?").bind(NOW).all<{ id: string }>()).results.map((r) => r.id);
  };

  it("first run only sets the watermark: no backlog mail", async () => {
    await setRecords(1);
    await add("a@example.com", "confirmed", "tok-a");
    await emailNewFiles(E());
    expect(mails).toEqual([]);
    expect(await getState(env as any, "email_new_files")).toBe(NOW);
  });

  it("mails confirmed subscribers only, each with their own unsubscribe link, once", async () => {
    const ids = await setRecords(2);
    await setState(env as any, "email_new_files", "2098-01-01 00:00:00");
    await add("a@example.com", "confirmed", "tok-a");
    await add("b@example.com", "confirmed", "tok-b");
    await add("p@example.com", "pending", "tok-p");
    await add("u@example.com", "unsubscribed", "tok-u");
    await emailNewFiles(E());
    expect(mails.map((m) => m.to[0]).sort()).toEqual(["a@example.com", "b@example.com"]);
    for (const m of mails) {
      expect(m.subject).toBe("2 new files in the archive");
      for (const id of ids) expect(m.html).toContain(`/doc/${encodeURIComponent(id)}`);
      expect(m.html).toContain(`unsubscribe?token=tok-${m.to[0][0]}`);
    }
    await emailNewFiles(E());
    expect(mails).toHaveLength(2);
  });

  it("a single new file is named in the subject", async () => {
    const [id] = await setRecords(1);
    await setState(env as any, "email_new_files", "2098-01-01 00:00:00");
    await add("a@example.com", "confirmed", "tok-a");
    await emailNewFiles(E());
    expect(mails[0].subject).toBe(`New file: ${id}`);
  });

  // BUG (2026-12-29, not fixed here): the watermark moves before the sends and their result is ignored, so a
  // Resend outage loses that alert for everyone. Drop .fails together with the fix.
  it.fails("a digest Resend refused is sent on a later tick", async () => {
    await setRecords(1);
    await setState(env as any, "email_new_files", "2098-01-01 00:00:00");
    await add("a@example.com", "confirmed", "tok-a");
    resendStatus = 500;
    await emailNewFiles(E());
    mails = [];
    resendStatus = 200;
    await emailNewFiles(E());
    expect(mails).toHaveLength(1);
  });

  it("does nothing while email is off (the watermark waits too)", async () => {
    await setRecords(1);
    await emailNewFiles(E({ RESEND_API_KEY: undefined }));
    expect(await getState(env as any, "email_new_files")).toBeNull();
  });
});
