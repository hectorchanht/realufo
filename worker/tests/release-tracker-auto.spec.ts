// A new war.gov release ships by itself and the tracker follows the database
// (Hector 2026-10-25: conv-732 no Telegram approval, conv-733 driven by the DB,
// conv-734 a short cache is fine). What broke it before: Release 07 sat 'pending'
// behind the gate and the tracker listed it with 0 files.
import { env, createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { SERIES_TTL, trackerData } from "../routes/releases";

const ORIGIN = "https://rta";
const ASSETS = { fetch: async () => new Response("<html><head><!--META--></head><body><div id=\"root\"></div></body></html>", { headers: { "content-type": "text/html" } }) };
// The gate is ON here on purpose: releases must not depend on it being off.
const E = {
  ...env, ASSETS, FEATURE_GATE: "on", TELEGRAM_BOT_TOKEN: "x", TELEGRAM_OWNER_ID: "777",
  FEATURE_X: "off", X_POLLS: "", FEATURE_PUSH: "off", FEATURE_SOCIAL_TG: "off", FEATURE_SOCIAL_FB: "off", FEATURE_SOCIAL_IG: "off",
  FEATURE_SOCIAL_THREADS: "off", FEATURE_SOCIAL_BSKY: "off", FEATURE_SOCIAL_YT: "off", FEATURE_SOCIAL_TIKTOK: "off",
} as any;

const get = async (path: string) => {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(ORIGIN + path), E, ctx);
  await waitOnExecutionContext(ctx);
  return res;
};
const cron = async () => {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController(), E, ctx);
  await waitOnExecutionContext(ctx);
};
// Stands for "SERIES_TTL has passed": only the series memo is dropped, so any
// other cache still holding the old page fails the test.
const seriesExpires = () => caches.default.delete(new Request(`${ORIGIN}/__releases`));

let calls: string[] = [];
beforeAll(() => seedTestDB(env.DB));
beforeEach(async () => {
  calls = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
    calls.push(String(u?.url ?? u));
    return new Response("{}");
  });
  await seriesExpires();
  await env.DB.prepare("DELETE FROM records WHERE id LIKE 'RTA-%'").run();
  await env.DB.batch(["RTA-1", "RTA-2"].map((id) =>
    env.DB.prepare("INSERT INTO records(id,archive,kind,title,status,doc_date,agency) VALUES (?,'wargov','pdf','New drop','pending','7/10/26','DoW')").bind(id)));
});
afterEach(() => vi.restoreAllMocks());

describe("a new release, from ingest to the tracker", () => {
  it("does not list a release while none of its files are live", async () => {
    const d = await trackerData(E, ORIGIN, "2026-07-11");
    expect(d.series.map((r) => [r.no, r.files])).toEqual([[1, 12], [2, 8]]);
    expect(d.window!.next).toBe(3);
  });

  it("goes live on the cron with the gate on, and Telegram is never asked", async () => {
    await cron();
    const { results } = await env.DB.prepare("SELECT status FROM records WHERE id LIKE 'RTA-%'").all<{ status: string }>();
    expect(results.map((r) => r.status)).toEqual(["live", "live"]);
    expect(calls.filter((u) => u.includes("api.telegram.org"))).toEqual([]);
    expect((await env.DB.prepare("SELECT count(*) n FROM bot_jobs WHERE stream='record'").first<{ n: number }>())!.n).toBe(0);
  });

  it("reaches /api/releases and the /releases page with no edit, once the series memo expires", async () => {
    expect(await (await get("/releases")).text()).not.toContain("/release/3"); // primes every cache
    await cron();
    await seriesExpires();
    const api: any = await (await get("/api/releases")).json();
    expect(api.series.at(-1)).toMatchObject({ no: 3, date: "2026-07-10", files: 2 });
    expect(await (await get("/releases")).text()).toContain("/release/3");
  });

  it("caches the tracker, for minutes: series memo <= 5 min, page and API with no long stale window", async () => {
    expect(SERIES_TTL).toBeGreaterThan(0);
    expect(SERIES_TTL).toBeLessThanOrEqual(300);
    const before: any = await (await get("/api/releases")).json();
    await cron();
    const cached: any = await (await get("/api/releases")).json(); // memo still valid
    expect(cached.series).toEqual(before.series);
    for (const path of ["/releases", "/api/releases"]) {
      const cc = (await get(path)).headers.get("cache-control")!;
      expect(cc, path).not.toContain("stale-while-revalidate");
      for (const [, s] of cc.matchAll(/max-?age=(\d+)/g)) expect(Number(s), path).toBeLessThanOrEqual(300);
    }
  });
});
