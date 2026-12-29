// webhookTick: which records and releases the cron announces to webhook subscribers, and when.
import { env } from "cloudflare:test";
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { seedTestDB } from "./helpers";
import { createWebhook, webhookTick } from "../lib/webhooks";
import { getState } from "../lib/push";
import { wargovReleases } from "../lib/facets";

const E = env as any;
let sent: { event: string; data: any }[];
const deliver = (async (_u: string, init: RequestInit) => {
  const { event, data } = JSON.parse(String(init.body));
  sent.push({ event, data });
  return new Response("ok");
}) as any;
const addRecord = (id: string, createdAt: string, docDate: string | null = null, status = "live") =>
  env.DB.prepare("INSERT INTO records(id,archive,agency,title,kind,doc_date,status,created_at) VALUES(?,'wargov','DOW','t','pdf',?,?,?)")
    .bind(id, docDate, status, createdAt).run();

beforeAll(() => seedTestDB(env.DB));
beforeEach(async () => {
  sent = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  await env.DB.batch([
    env.DB.prepare("DELETE FROM webhook_subs"),
    env.DB.prepare("DELETE FROM push_state WHERE k LIKE 'webhook_%'"),
    env.DB.prepare("DELETE FROM records WHERE id LIKE 'WHT-%'"),
  ]);
  await createWebhook(E, "https://sub.example.com/h");
});
afterEach(() => vi.restoreAllMocks());
const records = () => sent.filter((s) => s.event === "records.created");
const releases = () => sent.filter((s) => s.event === "release.created");

describe("webhookTick", () => {
  it("the first run only sets the record watermark: no backlog flood", async () => {
    await webhookTick(E, deliver);
    expect(records()).toEqual([]);
    expect(await getState(E, "webhook_files")).toBeTruthy();
  });
  it("announces a new live record once, never one that is not live yet", async () => {
    await webhookTick(E, deliver);
    sent = [];
    await addRecord("WHT-PENDING", "2099-01-01 00:00:00", null, "pending");
    await addRecord("WHT-NEW", "2099-01-01 00:00:01");
    await webhookTick(E, deliver);
    expect(records().map((r) => r.data)).toEqual([
      { count: 1, records: [{ id: "WHT-NEW", archive: "wargov", url: "https://realufo.org/doc/WHT-NEW" }] },
    ]);
    await webhookTick(E, deliver);
    expect(records()).toHaveLength(1);
  });
  it("a delivery that fails is not sent again on the next tick", async () => {
    await webhookTick(E, deliver);
    await addRecord("WHT-DOWN", "2099-01-02 00:00:00");
    const down = vi.fn(async () => new Response("", { status: 500 }));
    await webhookTick(E, down as any);
    expect(down).toHaveBeenCalledTimes(1);
    sent = [];
    await webhookTick(E, deliver);
    expect(sent).toEqual([]);
  });
  it("announces a new war.gov release once, with its number", async () => {
    await webhookTick(E, deliver);
    sent = [];
    const before = (await wargovReleases(E)).length;
    await addRecord("WHT-REL", "2000-01-01 00:00:00", "12/31/29");
    await webhookTick(E, deliver);
    expect(releases().map((r) => r.data.no)).toEqual([before + 1]);
    await webhookTick(E, deliver);
    expect(releases()).toHaveLength(1);
  });
  // Bug, not fixed here: a failed watermark read counts as "nothing announced yet"
  // (getState().catch(() => null) ?? 0), so one D1 blip re-sends every past release.
  // Remove .fails together with the fix.
  it.fails("a failed watermark read does not re-announce old releases", async () => {
    await webhookTick(E, deliver);
    expect((await wargovReleases(E)).length).toBeGreaterThan(0);
    sent = [];
    const DB = {
      prepare: (sql: string) => {
        if (sql.startsWith("SELECT v FROM push_state")) throw new Error("D1 DB is overloaded");
        return env.DB.prepare(sql);
      },
    };
    await webhookTick({ ...E, DB }, deliver);
    expect(releases()).toEqual([]);
  });
});
