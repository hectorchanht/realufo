// Dawn Top Picks v1 core: the one shape every third-party "top picks" source
// (Spaceflight News, Pixabay, …) is served through, so each source degrades the
// same way. This folder (dawn-studio lib/dawn-toppicks/v1) owns the contract;
// a consumer keeps a byte-identical synced copy, because a Worker bundles its
// imports at build time, and its CI compares that copy with this one.
// Nothing here knows about any app: callers pass the query, the cache origin
// and the fetch implementation.
//
// Degradation ladder (never a blank screen, never a slow page):
//   1. fresh cache hit            → status "fresh" (or the cached stale/fallback verdict)
//   2. live call succeeds         → status "fresh", stored as fresh + last-good
//   3. live call fails / is empty → last-good copy → status "stale"
//   4. no last-good copy          → status "fallback", items [] (the UI hides the block)
// A failed call is memoised for FAIL_TTL so an outage costs one upstream hit per
// colo per minute, not one per visitor; every call has a hard timeout.

export type PickStatus = "fresh" | "stale" | "fallback";
export type FailReason = "timeout" | "rate-limited" | "http" | "network" | "bad-response" | "empty" | "no-key";
export type Fetched<T> = { ok: true; items: T[] } | { ok: false; reason: FailReason };
export type PickResult<T> = {
  source: string;
  status: PickStatus;
  items: T[];
  reason?: FailReason;
  fetchedAt: string | null; // when the items were fetched upstream (ISO); null = never
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface PickStore {
  get<V>(key: string): Promise<V | null>;
  put<V>(key: string, value: V, ttlSec: number): Promise<void>;
}

export const FAIL_TTL = 60;

// Workers Cache API store (per colo). Keys must be absolute URLs.
export const cacheApiStore = (cache: Cache = caches.default): PickStore => ({
  async get<V>(key: string) {
    const hit = await cache.match(new Request(key));
    return hit ? hit.json<V>() : null;
  },
  async put<V>(key: string, value: V, ttlSec: number) {
    await cache.put(
      new Request(key),
      new Response(JSON.stringify(value), {
        headers: { "content-type": "application/json", "cache-control": `max-age=${ttlSec}` },
      })
    );
  },
});

// GET with a hard timeout. Returns the Response for 2xx, else the failure reason.
export async function timedGet(
  url: string,
  { fetchImpl = fetch, timeoutMs = 3000, headers }: { fetchImpl?: FetchLike; timeoutMs?: number; headers?: Record<string, string> } = {}
): Promise<Response | FailReason> {
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, timeoutMs);
  try {
    // Race too: an injected fetch may ignore the signal.
    const res = await Promise.race([
      fetchImpl(url, { headers: { accept: "application/json", ...headers }, signal: ctl.signal }),
      new Promise<never>((_, rej) => ctl.signal.addEventListener("abort", () => rej(new Error("timeout")))),
    ]);
    if (res.status === 429) return "rate-limited";
    if (!res.ok) return "http";
    return res;
  } catch {
    return timedOut ? "timeout" : "network";
  } finally {
    clearTimeout(timer);
  }
}

export async function readJson(res: Response): Promise<unknown | FailReason> {
  try {
    return await res.json();
  } catch {
    return "bad-response";
  }
}

export async function topPick<T>(opts: {
  source: string;
  key: string; // absolute URL without ? or #, unique per source + query
  ttl: number; // fresh lifetime (s)
  staleTtl: number; // how long a last-good copy may stand in (s)
  load: () => Promise<Fetched<T>>;
  store?: PickStore;
  now?: () => Date;
}): Promise<PickResult<T>> {
  const store = opts.store ?? cacheApiStore();
  const now = opts.now ?? (() => new Date());
  // Two real URLs: the Cache API drops a #fragment, so "#fresh" and "#last" would be one entry.
  const freshKey = `${opts.key}/fresh`;
  const lastKey = `${opts.key}/last`;

  const hit = await store.get<PickResult<T>>(freshKey).catch(() => null);
  if (hit) return hit;

  let got: Fetched<T>;
  try {
    got = await opts.load();
  } catch {
    got = { ok: false, reason: "network" };
  }
  if (got.ok && got.items.length) {
    const result: PickResult<T> = { source: opts.source, status: "fresh", items: got.items, fetchedAt: now().toISOString() };
    await Promise.all([store.put(freshKey, result, opts.ttl), store.put(lastKey, result, opts.staleTtl)]).catch(() => {});
    return result;
  }
  const reason: FailReason = got.ok ? "empty" : got.reason;
  const last = await store.get<PickResult<T>>(lastKey).catch(() => null);
  const result: PickResult<T> = last
    ? { ...last, status: "stale", reason }
    : { source: opts.source, status: "fallback", items: [], reason, fetchedAt: null };
  await store.put(freshKey, result, FAIL_TTL).catch(() => {});
  return result;
}
