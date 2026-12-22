// worker/tests/timeline.spec.ts — GET /api/timeline (free-text dates → per-year counts).
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import worker from "../index";
import { yearOf } from "../lib/facets";
import { seedTestDB } from "./helpers";

const get = async () => (await worker.fetch(new Request("https://x/api/timeline"), env as any, {} as any)).json<any>();
beforeAll(() => seedTestDB(env.DB));
// Hide seeded rows from the date parser rather than deleting them (other tables reference records).
beforeEach(() => env.DB.batch([
  env.DB.prepare("DELETE FROM records WHERE id LIKE 'TL-%'"),
  env.DB.prepare("UPDATE records SET incident_date=NULL"),
]));

describe("timeline", () => {
  it("merges date spellings into years, oldest first, and counts the undated", async () => {
    const seeded = (await env.DB.prepare("SELECT count(*) c FROM records").first<{ c: number }>())!.c;
    const dates = ["7/8/47", "July 1947", "1947-06-24", "11/14/2004", "2004", "N/A", "", null, "unknown"];
    await env.DB.batch(dates.map((d, i) => env.DB.prepare("INSERT INTO records(id,title,incident_date) VALUES(?,?,?)").bind(`TL-${i}`, "t", d)));
    expect(await get()).toEqual({
      years: [{ year: 1947, count: 3 }, { year: 2004, count: 2 }],
      dated: 5, undated: seeded + 4, peak: { year: 1947, count: 3 }, min: 1947, max: 2004,
    });
  });

  it("no dated records: nulls, not a crash", async () => {
    expect(await get()).toMatchObject({ years: [], dated: 0, peak: null, min: null, max: null });
  });
});

describe("yearOf", () => {
  it("two-digit years never land in the future", () => {
    const yy = new Date().getFullYear() % 100;
    const two = (n: number) => String(n).padStart(2, "0");
    expect(yearOf(`1/1/${two(yy)}`)).toBe(`20${two(yy)}`);
    expect(yearOf(`1/1/${two(yy + 1)}`)).toBe(`19${two(yy + 1)}`);
  });
  it("ignores text with no usable year", () => {
    for (const d of [null, "", "N/A", "1/1", "file 19471"]) expect(yearOf(d)).toBeNull();
  });
});
