import { env } from "cloudflare:test";
import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "../index";
import { fetchPixabayImages, normalizeHit, pixabayUrl, PIXABAY_TTL } from "../lib/toppicks/pixabay";
import { topicImages } from "../routes/topPicks";
import type { PickStore } from "../lib/toppicks/core";

const hit = (id: number, extra: Record<string, unknown> = {}) => ({
  id, pageURL: `https://pixabay.com/photos/x-${id}/`, previewURL: `https://cdn.pixabay.com/p/${id}_150.jpg`,
  webformatURL: `https://pixabay.com/get/${id}_640.jpg`, webformatWidth: 640, webformatHeight: 427, user: "someone", tags: "night, sky", ...extra,
});
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const f = (r: () => Response | Promise<Response>) => (async () => r()) as unknown as typeof fetch;

afterEach(() => vi.restoreAllMocks());

describe("Pixabay client", () => {
  it("no key → no-key, and no network call", async () => {
    const spy = vi.fn();
    expect(await fetchPixabayImages(undefined, { q: "ufo" }, { fetchImpl: spy as any })).toEqual({ ok: false, reason: "no-key" });
    expect(spy).not.toHaveBeenCalled();
  });
  it("builds a safesearch photo query", () => {
    const u = new URL(pixabayUrl("K", { q: "night sky" }));
    expect(u.origin + u.pathname).toBe("https://pixabay.com/api/");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ key: "K", q: "night sky", image_type: "photo", safesearch: "true" });
  });
  it("success normalizes hits; drops malformed ones", async () => {
    const r = await fetchPixabayImages("K", { q: "ufo" }, { fetchImpl: f(() => jsonRes({ hits: [hit(1), hit(2, { webformatURL: "javascript:x" })] })) });
    expect(r).toEqual({ ok: true, items: [normalizeHit(hit(1))] });
  });
  it("no results / error / rate limit / junk / timeout", async () => {
    expect(await fetchPixabayImages("K", { q: "ufo" }, { fetchImpl: f(() => jsonRes({ hits: [] })) })).toEqual({ ok: false, reason: "empty" });
    expect(await fetchPixabayImages("K", { q: "ufo" }, { fetchImpl: f(() => new Response("[ERROR 400] Invalid or missing API key", { status: 400 })) })).toEqual({ ok: false, reason: "http" });
    expect(await fetchPixabayImages("K", { q: "ufo" }, { fetchImpl: f(() => new Response("", { status: 429 })) })).toEqual({ ok: false, reason: "rate-limited" });
    expect(await fetchPixabayImages("K", { q: "ufo" }, { fetchImpl: f(() => new Response("nope")) })).toEqual({ ok: false, reason: "bad-response" });
    expect(await fetchPixabayImages("K", { q: "ufo" }, { timeoutMs: 30, fetchImpl: (() => new Promise(() => {})) as any })).toEqual({ ok: false, reason: "timeout" });
  });
});

describe("topicImages (route logic)", () => {
  const mem = () => {
    const m = new Map<string, { v: unknown; ttl: number }>();
    const store: PickStore = { async get<V>(k: string) { return (m.get(k)?.v as V) ?? null; }, async put(k, v, ttl) { m.set(k, { v, ttl }); } };
    return { store, m };
  };
  it("caches 24h (Pixabay terms) under a key that never contains the API key", async () => {
    const { store, m } = mem();
    const r = await topicImages("UFO", "SECRET123", "https://o.test", { store, fetchImpl: f(() => jsonRes({ hits: [hit(1)] })) });
    expect(r.status).toBe("fresh");
    expect([...m.keys()].every((k) => !k.includes("SECRET123"))).toBe(true);
    expect([...m.values()].every((e) => e.ttl === PIXABAY_TTL)).toBe(true);
    expect(JSON.stringify(r)).not.toContain("SECRET123");
  });
  it("off-allowlist topic → fallback without upstream call", async () => {
    const spy = vi.fn();
    expect(await topicImages("anything", "K", "https://o.test", { fetchImpl: spy as any })).toMatchObject({ status: "fallback", reason: "empty", items: [] });
    expect(spy).not.toHaveBeenCalled();
  });
  it("upstream error with no last-good → fallback", async () => {
    const { store } = mem();
    expect(await topicImages("stars", "K", "https://o.test", { store, fetchImpl: f(() => new Response("", { status: 500 })) })).toMatchObject({ status: "fallback", reason: "http", items: [] });
  });
});

describe("GET /api/top-picks/images", () => {
  it("without PIXABAY_KEY: 200 fallback no-key, no upstream call", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    const res = await worker.fetch(new Request("https://px.test/api/top-picks/images?q=ufo"), { ...env, PIXABAY_KEY: undefined } as any, { waitUntil() {} } as any);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ source: "pixabay", status: "fallback", items: [], reason: "no-key", fetchedAt: null });
    expect(spy).not.toHaveBeenCalled();
  });
});
