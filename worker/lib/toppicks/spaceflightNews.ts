// Spaceflight News API v4 client (https://api.spaceflightnewsapi.net/v4/docs/),
// keyless. Generic: the caller picks the title terms and the word filter, so
// any Dawn app can ask for its own slice of space news.
import { readJson, timedGet, type FailReason, type FetchLike, type Fetched } from "./core";

export const SNAPI_BASE = "https://api.spaceflightnewsapi.net/v4";
export const SNAPI_SOURCE = "spaceflightnews";
export const SNAPI_HOME = "https://www.spaceflightnewsapi.net/";

export type NewsItem = {
  id: string; // "snapi:<id>"
  title: string;
  url: string;
  site: string;
  summary: string;
  image: string | null;
  publishedAt: string; // ISO
};

export type SnapiQuery = {
  titleAny?: string[]; // SNAPI title_contains_one (substring match upstream)
  match?: RegExp; // tighter local filter on title + summary (e.g. word-boundary terms)
  limit?: number; // items wanted after filtering (default 6)
  fetchLimit?: number; // items asked from upstream (default 30 when filtering, else limit)
};

const isHttp = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function snapiUrl(q: SnapiQuery = {}): string {
  const limit = q.fetchLimit ?? (q.match || q.titleAny ? 30 : q.limit ?? 6);
  const p = new URLSearchParams({ limit: String(limit), ordering: "-published_at" });
  if (q.titleAny?.length) p.set("title_contains_one", q.titleAny.join(","));
  return `${SNAPI_BASE}/articles/?${p}`;
}

export function normalizeArticle(a: unknown): NewsItem | null {
  if (!a || typeof a !== "object") return null;
  const r = a as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim() : "";
  if (!title || !isHttp(r.url) || (typeof r.id !== "number" && typeof r.id !== "string")) return null;
  const published = typeof r.published_at === "string" && !Number.isNaN(Date.parse(r.published_at)) ? r.published_at : null;
  if (!published) return null;
  return {
    id: `snapi:${r.id}`,
    title: clip(title, 200),
    url: r.url,
    site: typeof r.news_site === "string" && r.news_site.trim() ? r.news_site.trim() : new URL(r.url).hostname,
    summary: clip(typeof r.summary === "string" ? r.summary.trim() : "", 280),
    image: isHttp(r.image_url) ? r.image_url : null,
    publishedAt: new Date(published).toISOString(),
  };
}

export async function fetchSpaceflightNews(
  q: SnapiQuery = {},
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<Fetched<NewsItem>> {
  const res = await timedGet(snapiUrl(q), opts);
  if (typeof res === "string") return { ok: false, reason: res };
  const body = await readJson(res);
  if (typeof body === "string") return { ok: false, reason: body as FailReason };
  const results = (body as { results?: unknown })?.results;
  if (!Array.isArray(results)) return { ok: false, reason: "bad-response" };
  let items = results.map(normalizeArticle).filter((x): x is NewsItem => x !== null);
  if (q.match) {
    const re = new RegExp(q.match.source, q.match.flags.replace("g", ""));
    items = items.filter((n) => re.test(n.title) || re.test(n.summary));
  }
  items = items.slice(0, q.limit ?? 6);
  return items.length ? { ok: true, items } : { ok: false, reason: "empty" };
}

// Topical items first, then fill from a general feed; de-duplicated by id and URL.
export function mergeNews(primary: NewsItem[], fill: NewsItem[], limit: number): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const n of [...primary, ...fill]) {
    if (seen.has(n.id) || seen.has(n.url)) continue;
    seen.add(n.id).add(n.url);
    out.push(n);
    if (out.length >= limit) break;
  }
  return out;
}
