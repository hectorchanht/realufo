import { env } from "cloudflare:test";
import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "../index";
import { spaceNews } from "../routes/topPicks";
import type { PickStore } from "../lib/toppicks/core";

// Each test uses its own origin so the Cache API memo from one test never leaks into the next.
let n = 0;
const call = (path: string) => worker.fetch(new Request(`https://tp${++n}-${Date.now()}.test${path}`), env as any, { waitUntil() {}, passThroughOnException() {} } as any);
const art = (id: number, title: string) => ({
  id, title, url: `https://news.example/${id}`, news_site: "Example", summary: "s", image_url: null, published_at: "2026-12-12T10:00:00Z",
});

afterEach(() => vi.restoreAllMocks());

describe("GET /api/top-picks/space-news", () => {
  it("serves UAP stories first, then latest headlines, from the Spaceflight News API", async () => {
    const seen: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
      const url = String(u instanceof Request ? u.url : u);
      seen.push(url);
      if (!url.startsWith("https://api.spaceflightnewsapi.net/v4/articles/")) throw new Error("unexpected fetch " + url);
      const topical = new URL(url).searchParams.has("title_contains_one");
      const results = topical ? [art(1, "Pentagon releases new UAP files"), art(2, "Aaron joins crew")] : [art(3, "Starship flies again"), art(1, "Pentagon releases new UAP files")];
      return new Response(JSON.stringify({ results }), { headers: { "content-type": "application/json" } });
    });
    const res = await call("/api/top-picks/space-news");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    const body = await res.json<any>();
    expect(body.source).toBe("spaceflightnews");
    expect(body.status).toBe("fresh");
    expect(body.items.map((i: any) => i.id)).toEqual(["snapi:1", "snapi:3"]);
    expect(seen).toHaveLength(2);
  });

  it("upstream down: 200 with status fallback and no items (page hides the block, never errors)", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("down", { status: 503 }));
    const res = await call("/api/top-picks/space-news");
    expect(res.status).toBe(200);
    const body = await res.json<any>();
    expect(body).toMatchObject({ source: "spaceflightnews", status: "fallback", items: [], reason: "http" });
  });

  it("one side failing still serves the other", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
      const url = String(u instanceof Request ? u.url : u);
      if (new URL(url).searchParams.has("title_contains_one")) return new Response("", { status: 429 });
      return new Response(JSON.stringify({ results: [art(9, "Artemis update")] }));
    });
    const body = await (await call("/api/top-picks/space-news")).json<any>();
    expect(body.status).toBe("fresh");
    expect(body.items.map((i: any) => i.id)).toEqual(["snapi:9"]);
  });

  it("topical side failing later keeps its own last-good UAP stories (status stale), latest stays fresh", async () => {
    const m = new Map<string, unknown>();
    const store: PickStore = { async get<V>(k: string) { return (m.get(k) as V) ?? null; }, async put(k, v) { m.set(k, v); } };
    let topicalDown = false;
    const fetchImpl = (async (u: string) => {
      const topical = new URL(u).searchParams.has("title_contains_one");
      if (topical && topicalDown) throw new Error("upstream hung up");
      return new Response(JSON.stringify({ results: topical ? [art(1, "AARO annual UAP report")] : [art(5, "Launch roundup")] }));
    }) as any;
    const r1 = await spaceNews("https://o.test", { store, fetchImpl });
    expect(r1.status).toBe("fresh");
    expect(r1.items.map((i) => i.id)).toEqual(["snapi:1", "snapi:5"]);
    // topical fresh copy expires; upstream for topical now fails
    for (const k of [...m.keys()]) if (k.includes("/topical#fresh")) m.delete(k);
    topicalDown = true;
    const r2 = await spaceNews("https://o.test", { store, fetchImpl });
    expect(r2.status).toBe("stale");
    expect(r2.reason).toBe("network");
    expect(r2.items.map((i) => i.id)).toEqual(["snapi:1", "snapi:5"]);
  });

  it("a quiet UAP week (topical empty) is not an outage: status fresh with latest headlines", async () => {
    const m = new Map<string, unknown>();
    const store: PickStore = { async get<V>(k: string) { return (m.get(k) as V) ?? null; }, async put(k, v) { m.set(k, v); } };
    const fetchImpl = (async (u: string) =>
      new Response(JSON.stringify({ results: new URL(u).searchParams.has("title_contains_one") ? [] : [art(7, "Crew-13 docks")] }))) as any;
    const r = await spaceNews("https://o.test", { store, fetchImpl });
    expect(r).toMatchObject({ status: "fresh", reason: "empty" });
    expect(r.items.map((i) => i.id)).toEqual(["snapi:7"]);
  });
});
