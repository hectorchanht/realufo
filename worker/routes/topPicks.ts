// Top-picks API routes (board goal dawn-studio-apps-top-picks-api, RealUFO =
// order #2). RealUFO's own choices live here — which words count as UAP news,
// how many items, TTLs; the clients in lib/toppicks/ stay app-agnostic.
//
// GET /api/top-picks/images?q=<topic> → PickResult<ImageItem> from Pixabay, for
// illustration. Topics are a fixed allowlist (no open proxy burning the key's
// quota). Without the PIXABAY_KEY secret it answers status "fallback",
// reason "no-key" and makes no upstream call.
//
// GET /api/top-picks/space-news → PickResult<NewsItem>: UAP/UFO stories from the
// Spaceflight News API first, filled with the latest spaceflight headlines.
// Always 200 with a PickResult; on any upstream failure the body says
// status "stale" (last-good copy) or "fallback" (items []), and the page hides
// the block — the archive itself never waits on this call (it is fetched
// client-side, after the page renders).
import type { Env } from "../env";
import { json } from "../lib/json";
import { topPick, type FailReason, type FetchLike, type PickResult, type PickStatus, type PickStore } from "../lib/toppicks/core";
import { fetchSpaceflightNews, mergeNews, SNAPI_SOURCE, type NewsItem } from "../lib/toppicks/spaceflightNews";
import { fetchPixabayImages, PIXABAY_SOURCE, PIXABAY_TTL, type ImageItem } from "../lib/toppicks/pixabay";

export const SPACE_NEWS_TERMS = ["UAP", "UAPs", "UFO", "UFOs", "AARO", "anomalous"];
export const SPACE_NEWS_MATCH = /\b(UAPs?|UFOs?|AARO|unidentified anomalous|unidentified aerial)\b/i;
export const SPACE_NEWS_LIMIT = 6;
export const SPACE_NEWS_TOPICAL_LIMIT = 3; // UAP stories are rare and often years old: leave room for this week's headlines
export const SPACE_NEWS_TTL = 1800; // latest headlines: 30 min fresh
export const SPACE_NEWS_TOPICAL_TTL = 6 * 3600; // UAP stories are rare: 6 h fresh
export const SPACE_NEWS_STALE_TTL = 7 * 86400; // a week-old last-good copy beats an empty block
const UPSTREAM_TIMEOUT_MS = 3000;
const TOPICAL_TIMEOUT_MS = 5000; // SNAPI's filtered query intermittently takes >3 s (measured 2026-12-13)

const CACHE_HEADERS = { "cache-control": "public, max-age=300" };

// Two independent ladders (topical UAP stories, latest headlines), so one side
// timing out keeps its own last-good copy instead of dropping it; then merged,
// topical first. status: fallback if no items at all, stale if either side
// with items is serving a last-good copy, else fresh.
export async function spaceNews(origin: string, deps: { fetchImpl?: FetchLike; store?: PickStore } = {}): Promise<PickResult<NewsItem>> {
  const base = { source: SNAPI_SOURCE, staleTtl: SPACE_NEWS_STALE_TTL, store: deps.store };
  const [topical, latest] = await Promise.all([
    topPick<NewsItem>({
      ...base,
      key: `${origin}/__toppicks/space-news/v2/topical`,
      ttl: SPACE_NEWS_TOPICAL_TTL,
      load: () => fetchSpaceflightNews(
        { titleAny: SPACE_NEWS_TERMS, match: SPACE_NEWS_MATCH, limit: SPACE_NEWS_TOPICAL_LIMIT },
        { fetchImpl: deps.fetchImpl, timeoutMs: TOPICAL_TIMEOUT_MS }
      ),
    }),
    topPick<NewsItem>({
      ...base,
      key: `${origin}/__toppicks/space-news/v2/latest`,
      ttl: SPACE_NEWS_TTL,
      load: () => fetchSpaceflightNews({ limit: SPACE_NEWS_LIMIT }, { fetchImpl: deps.fetchImpl, timeoutMs: UPSTREAM_TIMEOUT_MS }),
    }),
  ]);
  const items = mergeNews(topical.items, latest.items, SPACE_NEWS_LIMIT);
  const sides = [topical, latest];
  const status: PickStatus = !items.length ? "fallback" : sides.some((r) => r.items.length && r.status === "stale") ? "stale" : "fresh";
  // Report a real failure over "empty" (a quiet UAP news week is not an outage).
  const reasons = sides.map((r) => r.reason).filter((r): r is FailReason => !!r);
  const reason = reasons.find((r) => r !== "empty") ?? reasons[0];
  const fetchedAt = sides.map((r) => r.fetchedAt).filter((t): t is string => !!t).sort()[0] ?? null;
  return { source: SNAPI_SOURCE, status, items, ...(reason ? { reason } : {}), fetchedAt };
}

export async function spaceNewsApi(req: Request, _env: Env) {
  return json(await spaceNews(new URL(req.url).origin), { headers: CACHE_HEADERS });
}

export const IMAGE_TOPICS = ["ufo", "night sky", "radar", "stars", "aircraft", "space"] as const;

export async function topicImages(
  topic: string,
  key: string | undefined,
  origin: string,
  deps: { fetchImpl?: FetchLike; store?: PickStore } = {}
) {
  const q = topic.trim().toLowerCase();
  if (!key || !(IMAGE_TOPICS as readonly string[]).includes(q)) {
    return { source: PIXABAY_SOURCE, status: "fallback" as const, items: [] as ImageItem[], reason: key ? ("empty" as const) : ("no-key" as const), fetchedAt: null };
  }
  return topPick<ImageItem>({
    source: PIXABAY_SOURCE,
    key: `${origin}/__toppicks/images/v1/${encodeURIComponent(q)}`, // never the API key
    ttl: PIXABAY_TTL,
    staleTtl: PIXABAY_TTL, // Pixabay terms: results cached at most 24h
    load: () => fetchPixabayImages(key, { q }, { fetchImpl: deps.fetchImpl, timeoutMs: UPSTREAM_TIMEOUT_MS }),
    store: deps.store,
  });
}

export async function topicImagesApi(req: Request, env: Env) {
  const url = new URL(req.url);
  return json(await topicImages(url.searchParams.get("q") ?? "", env.PIXABAY_KEY, url.origin), { headers: CACHE_HEADERS });
}
