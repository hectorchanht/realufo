// The Worker's own recovery paths: the one-time retry on a D1 overload, and the
// cron chain, where one crashed step must not stop the steps after it.
import { env } from "cloudflare:test";
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";

const steps = vi.hoisted(() => ({
  names: ["sweepStuck", "contentTick", "xbot", "social", "xpoll", "pushFiles", "pushDaily", "webhooks", "emailFiles", "emailCase", "hashbackfill"],
  ran: [] as string[],
  crash: new Set<string>(),
}));
const step = vi.hoisted(() => (name: string) => async () => {
  steps.ran.push(name);
  if (steps.crash.has(name)) throw new Error(`${name} down`);
});
vi.mock("../lib/gate", async (orig) => ({ ...(await orig<object>()), sweepStuck: step("sweepStuck") }));
vi.mock("../lib/contentTick", async (orig) => ({ ...(await orig<object>()), contentTick: step("contentTick") }));
vi.mock("../lib/xbot", async (orig) => ({ ...(await orig<object>()), tick: step("xbot") }));
vi.mock("../lib/social/tick", async (orig) => ({ ...(await orig<object>()), tick: step("social") }));
vi.mock("../lib/xpoll", async (orig) => ({ ...(await orig<object>()), pollTick: step("xpoll") }));
vi.mock("../lib/push", async (orig) => ({ ...(await orig<object>()), pushNewFiles: step("pushFiles"), pushDaily: step("pushDaily") }));
vi.mock("../lib/webhooks", async (orig) => ({ ...(await orig<object>()), webhookTick: step("webhooks") }));
vi.mock("../lib/email", async (orig) => ({ ...(await orig<object>()), emailNewFiles: step("emailFiles") }));
vi.mock("../lib/emailCase", async (orig) => ({ ...(await orig<object>()), emailCaseOfWeek: step("emailCase") }));
vi.mock("../routes/hashbackfill", async (orig) => ({ ...(await orig<object>()), hashBackfillTick: step("hashbackfill") }));

import worker from "../index";
import { seedTestDB } from "./helpers";

beforeAll(() => seedTestDB(env.DB));
let logs: string[];
beforeEach(() => {
  steps.ran.length = 0;
  steps.crash.clear();
  logs = [];
  vi.spyOn(console, "log").mockImplementation((...a) => void logs.push(a.join(" ")));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** env whose D1 throws `message` while `down()` is true; counts the handler runs through `tries`. */
function flakyDB(message: string, down: (tries: number) => boolean) {
  const seen = { tries: 0 };
  const DB = {
    prepare: (sql: string) => {
      // /api/votes and /api/timeline each issue exactly one of these per handler run
      if (/^SELECT 1 FROM threads|^SELECT incident_date d/.test(sql)) seen.tries++;
      if (!down(seen.tries)) return env.DB.prepare(sql);
      // like real D1: prepare/bind work, running the statement rejects
      const fail = async () => { throw new Error(message); };
      const stmt = { bind: () => stmt, first: fail, all: fail, run: fail };
      return stmt;
    },
    batch: (s: D1PreparedStatement[]) => env.DB.batch(s),
  };
  return { seen, env: { ...env, DB } as any };
}
const OVERLOAD = "D1 DB is overloaded. Requests queued for too long.";
const get = (e: any, method = "GET") => worker.fetch(new Request("https://x/api/timeline", { method }), e, {} as any);

describe("D1 overload retry", () => {
  it("a GET that hits a momentary overload is retried once and answers 200", async () => {
    const f = flakyDB(OVERLOAD, (n) => n === 1);
    const res = await get(f.env);
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).years.length).toBeGreaterThan(0);
    expect(f.seen.tries).toBe(2);
  });
  it("a D1 that stays overloaded gives a JSON 500 after exactly one retry", async () => {
    const f = flakyDB(OVERLOAD, () => true);
    const res = await get(f.env);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "internal error" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(f.seen.tries).toBe(2);
  });
  it("a POST is never replayed", async () => {
    const f = flakyDB(OVERLOAD, () => true);
    const res = await worker.fetch(
      new Request("https://x/api/votes", {
        method: "POST",
        headers: { "content-type": "application/json", "x-anon-id": "11111111-1111-4111-8111-111111111111" },
        body: JSON.stringify({ target_type: "thread", target_id: "T1" }),
      }),
      f.env, {} as any,
    );
    expect(res.status).toBe(500);
    expect(f.seen.tries).toBe(1);
  });
  it("an ordinary bug is not retried", async () => {
    const f = flakyDB("x is not a function", () => true);
    expect((await get(f.env)).status).toBe(500);
    expect(f.seen.tries).toBe(1);
  });
});

describe("security headers", () => {
  it("are on every answer, and embeds stay frameable", async () => {
    for (const path of ["/api/health", "/api/no-such-route", "/embed/badge"]) {
      const res = await worker.fetch(new Request("https://x" + path), env as any, {} as any);
      expect(res.headers.get("strict-transport-security"), path).toContain("max-age=31536000");
      expect(res.headers.get("x-content-type-options"), path).toBe("nosniff");
      expect(res.headers.get("referrer-policy"), path).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("x-frame-options"), path).toBeNull();
    }
  });
});

describe("cron chain", () => {
  const cron = async () => {
    const waits: Promise<unknown>[] = [];
    await worker.scheduled({} as any, env as any, { waitUntil: (p: Promise<unknown>) => void waits.push(p) } as any);
    await Promise.all(waits);
  };
  it("runs every step once, the stuck-job sweep first", async () => {
    await cron();
    expect(steps.ran).toEqual(steps.names);
  });
  it.each(steps.names)("a crash in %s is logged and the other steps still run", async (name) => {
    steps.crash.add(name);
    await cron();
    expect(steps.ran).toEqual(steps.names);
    expect(logs.filter((l) => l.includes(`${name} down`))).toHaveLength(1);
  });
});
