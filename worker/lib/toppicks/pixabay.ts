// Pixabay image search client (https://pixabay.com/api/docs/). Needs a free API
// key; without one the caller gets reason "no-key" and no network call is made.
// Pixabay's API terms: cache results for 24h, show a Pixabay credit wherever
// results are displayed, and use the returned URLs only to show search results
// (no permanent hotlinking) — so PIXABAY_TTL is 24h and items carry pageUrl/user
// for the credit line.
import { readJson, timedGet, type FailReason, type FetchLike, type Fetched } from "./core";

export const PIXABAY_BASE = "https://pixabay.com/api/";
export const PIXABAY_SOURCE = "pixabay";
export const PIXABAY_HOME = "https://pixabay.com/";
export const PIXABAY_TTL = 86400;

export type ImageItem = {
  id: string; // "pixabay:<id>"
  pageUrl: string;
  previewUrl: string;
  imageUrl: string; // webformatURL (≤640px)
  width: number;
  height: number;
  user: string;
  tags: string;
};

export type PixabayQuery = { q: string; perPage?: number; orientation?: "all" | "horizontal" | "vertical" };

const isHttp = (u: unknown): u is string => typeof u === "string" && /^https:\/\//i.test(u);

export function pixabayUrl(key: string, q: PixabayQuery): string {
  const p = new URLSearchParams({
    key,
    q: q.q.trim().slice(0, 100),
    image_type: "photo",
    safesearch: "true",
    per_page: String(Math.min(Math.max(q.perPage ?? 6, 3), 50)), // API allows 3..200
    orientation: q.orientation ?? "horizontal",
  });
  return `${PIXABAY_BASE}?${p}`;
}

export function normalizeHit(h: unknown): ImageItem | null {
  if (!h || typeof h !== "object") return null;
  const r = h as Record<string, unknown>;
  if (typeof r.id !== "number" || !isHttp(r.pageURL) || !isHttp(r.previewURL) || !isHttp(r.webformatURL)) return null;
  return {
    id: `pixabay:${r.id}`,
    pageUrl: r.pageURL,
    previewUrl: r.previewURL,
    imageUrl: r.webformatURL,
    width: typeof r.webformatWidth === "number" ? r.webformatWidth : 0,
    height: typeof r.webformatHeight === "number" ? r.webformatHeight : 0,
    user: typeof r.user === "string" ? r.user : "",
    tags: typeof r.tags === "string" ? r.tags : "",
  };
}

export async function fetchPixabayImages(
  key: string | undefined,
  q: PixabayQuery,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<Fetched<ImageItem>> {
  if (!key) return { ok: false, reason: "no-key" };
  if (!q.q.trim()) return { ok: false, reason: "empty" };
  const res = await timedGet(pixabayUrl(key, q), opts);
  if (typeof res === "string") return { ok: false, reason: res };
  const body = await readJson(res);
  if (typeof body === "string") return { ok: false, reason: body as FailReason };
  const hits = (body as { hits?: unknown })?.hits;
  if (!Array.isArray(hits)) return { ok: false, reason: "bad-response" };
  const items = hits.map(normalizeHit).filter((x): x is ImageItem => x !== null);
  return items.length ? { ok: true, items } : { ok: false, reason: "empty" };
}
