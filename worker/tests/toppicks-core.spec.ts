import { describe, it, expect } from "vitest";
import { topPick, timedGet, cacheApiStore, FAIL_TTL, type PickStore, type Fetched } from "../lib/toppicks/core";
import { fetchSpaceflightNews, mergeNews, normalizeArticle, snapiUrl, type NewsItem } from "../lib/toppicks/spaceflightNews";

// In-memory store that records TTLs, so cache/TTL behaviour is asserted exactly.
function memStore() {
  const m = new Map<string, { v: unknown; ttl: number }>();
  const store: PickStore = {
    async get<V>(k: string) {
      return (m.get(k)?.v as V) ?? null;
    },
    async put<V>(k: string, v: V, ttl: number) {
      m.set(k, { v: structuredClone(v), ttl });
    },
  };
  return { store, m };
}

const article = (id: number, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, url: `https://news.example/${id}`, news_site: "Example", summary: `summary ${id}`,
  image_url: `https://img.example/${id}.jpg`, published_at: "2026-12-12T10:00:00Z", ...extra,
});
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fetchReturning = (res: () => Response | Promise<Response>) => (async () => res()) as unknown as typeof fetch;

describe("timedGet", () => {
  it("maps 429 to rate-limited, 5xx to http, throw to network", async () => {
    expect(await timedGet("https://x/", { fetchImpl: fetchReturning(() => new Response("", { status: 429 })) })).toBe("rate-limited");
    expect(await timedGet("https://x/", { fetchImpl: fetchReturning(() => new Response("", { status: 503 })) })).toBe("http");
    expect(await timedGet("https://x/", { fetchImpl: (async () => { throw new Error("dns"); }) as unknown as typeof fetch })).toBe("network");
  });
  it("gives up after timeoutMs even if fetch never settles", async () => {
    const t0 = Date.now();
    const r = await timedGet("https://x/", { timeoutMs: 50, fetchImpl: (() => new Promise(() => {})) as unknown as typeof fetch });
    expect(r).toBe("timeout");
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe("topPick degradation ladder + cache/TTL", () => {
  const items: NewsItem[] = [normalizeArticle(article(1, "UAP report"))!];
  const ok = async (): Promise<Fetched<NewsItem>> => ({ ok: true, items });
  const fail = (reason: "timeout" | "http" | "rate-limited" | "empty") => async (): Promise<Fetched<NewsItem>> => ({ ok: false, reason });
  const base = { source: "s", key: "https://t/__tp/a", ttl: 1800, staleTtl: 604800 };

  it("success: fresh, stored as fresh(ttl) and last-good(staleTtl); second call is a cache hit", async () => {
    const { store, m } = memStore();
    let calls = 0;
    const load = async () => (calls++, ok());
    const r1 = await topPick({ ...base, store, load });
    expect(r1.status).toBe("fresh");
    expect(r1.items).toHaveLength(1);
    expect(r1.fetchedAt).toMatch(/^\d{4}-/);
    expect(m.get(`${base.key}/fresh`)!.ttl).toBe(1800);
    expect(m.get(`${base.key}/last`)!.ttl).toBe(604800);
    const r2 = await topPick({ ...base, store, load });
    expect(r2).toEqual(r1);
    expect(calls).toBe(1);
  });

  for (const reason of ["timeout", "http", "rate-limited", "empty"] as const) {
    it(`${reason} with a last-good copy: serves it as stale`, async () => {
      const { store } = memStore();
      // fresh copy expired, last-good still held
      await store.put(`${base.key}/last`, { source: "s", status: "fresh", items, fetchedAt: "2026-12-12T00:00:00.000Z" }, 604800);
      const r = await topPick({ ...base, store, load: fail(reason) });
      expect(r.status).toBe("stale");
      expect(r.reason).toBe(reason);
      expect(r.items).toEqual(items);
      expect(r.fetchedAt).toBe("2026-12-12T00:00:00.000Z");
    });
    it(`${reason} with no last-good copy: fallback, empty items, failure memoised for FAIL_TTL`, async () => {
      const { store, m } = memStore();
      let calls = 0;
      const load = async () => (calls++, fail(reason)());
      const r = await topPick({ ...base, store, load });
      expect(r).toEqual({ source: "s", status: "fallback", items: [], reason, fetchedAt: null });
      expect(m.get(`${base.key}/fresh`)!.ttl).toBe(FAIL_TTL);
      await topPick({ ...base, store, load });
      expect(calls).toBe(1); // outage costs one upstream hit per FAIL_TTL
    });
  }

  it("a throwing loader degrades instead of crashing", async () => {
    const { store } = memStore();
    const r = await topPick({ ...base, store, load: async () => { throw new Error("boom"); } });
    expect(r.status).toBe("fallback");
    expect(r.reason).toBe("network");
  });

  it("works on the real Workers Cache API store", async () => {
    let calls = 0;
    const key = `https://t/__tp/cacheapi-${Date.now()}`;
    const load = async () => (calls++, ok());
    expect((await topPick({ ...base, key, load })).status).toBe("fresh");
    expect((await topPick({ ...base, key, load })).status).toBe("fresh");
    expect(calls).toBe(1);
  });

  // The Cache API drops a #fragment, which a Map-based store cannot show: these two need the real one.
  it("real Cache API: the long-lived last-good copy never stands in as fresh", async () => {
    const key = `https://t/__tp/expiry-${Date.now()}`;
    let calls = 0;
    const load = async () => (calls++, ok());
    await topPick({ ...base, key, ttl: 1, load });
    await new Promise((r) => setTimeout(r, 2100));
    await topPick({ ...base, key, ttl: 1, load });
    expect(calls).toBe(2);
  });

  it("real Cache API: a memoised failure does not overwrite the last-good copy", async () => {
    const key = `https://t/__tp/memo-${Date.now()}`;
    await topPick({ ...base, key, ttl: 1, load: ok });
    await new Promise((r) => setTimeout(r, 2100));
    const r = await topPick({ ...base, key, load: fail("http") });
    expect(r).toMatchObject({ status: "stale", reason: "http", items });
    expect(await cacheApiStore().get(`${key}/last`)).toMatchObject({ status: "fresh", items });
    expect(await cacheApiStore().get(`${key}/fresh`)).toMatchObject({ status: "stale", reason: "http" });
  });
});

describe("Spaceflight News client", () => {
  it("builds a v4 URL with title terms, newest first", () => {
    const u = new URL(snapiUrl({ titleAny: ["UAP", "UFO"] }));
    expect(u.origin + u.pathname).toBe("https://api.spaceflightnewsapi.net/v4/articles/");
    expect(u.searchParams.get("title_contains_one")).toBe("UAP,UFO");
    expect(u.searchParams.get("ordering")).toBe("-published_at");
  });

  it("success: normalizes articles and applies the word filter (AARO ≠ Aaron)", async () => {
    const body = { results: [article(1, "NASA releases UAP report"), article(2, "Aaron Rose, mission manager"), article(3, "AARO briefs Congress")] };
    const r = await fetchSpaceflightNews({ titleAny: ["UAP", "AARO"], match: /\b(UAPs?|AARO)\b/i }, { fetchImpl: fetchReturning(() => jsonRes(body)) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.items.map((n) => n.id)).toEqual(["snapi:1", "snapi:3"]);
    expect(r.items[0]).toMatchObject({ title: "NASA releases UAP report", url: "https://news.example/1", site: "Example", image: "https://img.example/1.jpg", publishedAt: "2026-12-12T10:00:00.000Z" });
  });

  it("no results → empty", async () => {
    expect(await fetchSpaceflightNews({}, { fetchImpl: fetchReturning(() => jsonRes({ results: [] })) })).toEqual({ ok: false, reason: "empty" });
  });
  it("error response → http; 429 → rate-limited; junk body → bad-response; hang → timeout", async () => {
    expect(await fetchSpaceflightNews({}, { fetchImpl: fetchReturning(() => jsonRes({ detail: "x" }, 500)) })).toEqual({ ok: false, reason: "http" });
    expect(await fetchSpaceflightNews({}, { fetchImpl: fetchReturning(() => new Response("", { status: 429 })) })).toEqual({ ok: false, reason: "rate-limited" });
    expect(await fetchSpaceflightNews({}, { fetchImpl: fetchReturning(() => new Response("<html>")) })).toEqual({ ok: false, reason: "bad-response" });
    expect(await fetchSpaceflightNews({}, { fetchImpl: fetchReturning(() => jsonRes({ nope: 1 })) })).toEqual({ ok: false, reason: "bad-response" });
    expect(await fetchSpaceflightNews({}, { timeoutMs: 30, fetchImpl: (() => new Promise(() => {})) as unknown as typeof fetch })).toEqual({ ok: false, reason: "timeout" });
  });

  it("drops unsafe or malformed articles", () => {
    expect(normalizeArticle(article(1, "x", { url: "javascript:alert(1)" }))).toBeNull();
    expect(normalizeArticle(article(1, "", {}))).toBeNull();
    expect(normalizeArticle(article(1, "x", { published_at: "nope" }))).toBeNull();
    expect(normalizeArticle(article(1, "x", { image_url: "data:x" }))!.image).toBeNull();
  });

  it("mergeNews puts topical first, dedupes, caps", () => {
    const a = normalizeArticle(article(1, "a"))!, b = normalizeArticle(article(2, "b"))!, c = normalizeArticle(article(3, "c"))!;
    expect(mergeNews([b], [a, b, c], 2).map((n) => n.id)).toEqual(["snapi:2", "snapi:1"]);
  });
});
