// The Reading Shelf's daily schedule (Hector 2026-10-08: "Schedule to add 2 books per day").
// Queued titles carry releaseOn; the site shows them from that UTC day. These tests fail if
// the schedule over-releases, a title repeats, the D1 mirror drifts from the rendering list,
// or a surface (API, SSR, doc-page matcher, topic hubs) shows a title before its day.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { ROUTES } from "../lib/pages";
import { SHELF, PER_DAY, livePicks, shelfQueue, picksForRecord, picksForTopic } from "../lib/affiliate";

beforeAll(() => seedTestDB(env.DB));

const D = (s: string) => new Date(`${s}T12:00:00Z`);
const queued = SHELF.filter((p) => p.releaseOn);
const original = SHELF.filter((p) => !p.releaseOn);
// "🎧 Dimensions (Audiobook)" and "Dimensions: A Casebook" are the same work; a one-word
// main title ("UFOs: …") is too generic to compare on, so the full title is used then.
const work = (t: string) => {
  const full = t.replace(/^[^\p{L}\p{N}]+/u, "").replace(/\((audiobook|\d{4})\)/gi, "").trim().toLowerCase();
  const main = full.split(/[:!]/)[0].trim();
  return main.includes(" ") ? main : full;
};

describe("shelf schedule", () => {
  it("releases at most PER_DAY titles a day, with valid days", () => {
    const perDay = new Map<string, number>();
    for (const p of queued) {
      expect(p.releaseOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(p.releaseOn!))).toBe(false);
      perDay.set(p.releaseOn!, (perDay.get(p.releaseOn!) ?? 0) + 1);
    }
    for (const [day, n] of perDay) expect(n, day).toBeLessThanOrEqual(PER_DAY);
    expect(queued.length).toBeGreaterThan(0);
  });

  it("never repeats a title or a work already on the shelf", () => {
    const titles = SHELF.map((p) => p.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
    const originalWorks = new Set(original.map((p) => work(p.title)));
    for (const p of queued) expect(originalWorks.has(work(p.title)), p.title).toBe(false);
    const asins = SHELF.map((p) => p.asin).filter(Boolean);
    expect(new Set(asins).size).toBe(asins.length);
  });

  it("shows a queued title only from its release day (UTC)", () => {
    const first = queued.map((p) => p.releaseOn!).sort()[0];
    const dayBefore = new Date(Date.parse(`${first}T00:00:00Z`) - 1);
    expect(livePicks(dayBefore)).toHaveLength(original.length);
    const onDay = livePicks(new Date(`${first}T00:00:00Z`));
    expect(onDay.length).toBe(original.length + queued.filter((p) => p.releaseOn === first).length);
    expect(livePicks(D("2999-01-01"))).toHaveLength(SHELF.length);
  });

  it("reports queue depth", () => {
    const q = shelfQueue(D("2026-12-01"));
    expect(q).toEqual({
      today: "2026-12-01",
      perDay: PER_DAY,
      live: livePicks(D("2026-12-01")).length,
      queued: queued.filter((p) => p.releaseOn! > "2026-12-01").length,
      nextReleaseOn: "2026-12-02",
      lastReleaseOn: queued.map((p) => p.releaseOn!).sort().at(-1),
      daysLeft: new Set(queued.filter((p) => p.releaseOn! > "2026-12-01").map((p) => p.releaseOn)).size,
    });
    expect(shelfQueue(D("2999-01-01"))).toMatchObject({ queued: 0, nextReleaseOn: null, daysLeft: 0 });
  });

  it("keeps unreleased titles out of doc-page and topic picks", () => {
    const condon = "Scientific Study of Unidentified Flying Objects";
    const release = SHELF.find((p) => p.title === condon)!.releaseOn!;
    const before = new Date(Date.parse(`${release}T00:00:00Z`) - 1);
    const after = new Date(`${release}T00:00:00Z`);
    const titlesOf = (ps: { title: string }[]) => ps.map((p) => p.title);
    expect(titlesOf(picksForRecord("Condon committee memo", "University of Colorado", before))).not.toContain(condon);
    expect(titlesOf(picksForRecord("Condon committee memo", "University of Colorado", after))).toContain(condon);
    expect(titlesOf(picksForTopic("project-blue-book", before))).not.toContain(condon);
    expect(titlesOf(picksForTopic("project-blue-book", after))).toContain(condon);
  });

  it("D1 affiliate_picks mirrors the rendering list, release days included", async () => {
    const { results } = await env.DB.prepare("SELECT title, release_on FROM affiliate_picks ORDER BY sort").all<{ title: string; release_on: string | null }>();
    const d1 = new Map(results.map((r) => [r.title, r.release_on]));
    for (const p of queued) {
      expect(d1.has(p.title), `${p.title} missing from D1 — add it to a db/migrations file`).toBe(true);
      expect(d1.get(p.title), p.title).toBe(p.releaseOn);
    }
    const shelfTitles = new Set(SHELF.map((p) => p.title));
    for (const r of results) expect(shelfTitles.has(r.title), `${r.title} is in D1 but not in affiliate.ts`).toBe(true);
  });

  it("GET /api/shelf/queue answers with today's depth", async () => {
    const res = await worker.fetch(new Request("https://x/api/shelf/queue"), env as any, {} as any);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ...shelfQueue() });
  });

  it("the /shelf pre-render lists exactly today's live titles", async () => {
    const route = ROUTES.find((r) => r.pattern.test({ pathname: "/shelf" }))!;
    const page = await route.load(env as any, {}, new URL("https://x/shelf"));
    const n = livePicks().length;
    expect(page!.body.match(/rel="sponsored nofollow"/g)).toHaveLength(n);
    expect(page!.body).toContain(`<p>${n} books`);
    expect(page!.meta.description.startsWith(`${n} books`)).toBe(true);
  });
});
