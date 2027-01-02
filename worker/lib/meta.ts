import type { Env } from "../env";
import { esc, injectBody, snippet, DEFAULT_DESCRIPTION } from "./ssr";
import { ROUTES, type Page } from "./pages";
import { cachedJson } from "./cache";
import { decodedGroups } from "../router";

export { DEFAULT_DESCRIPTION, snippet };

export interface MetaInput {
  title: string;
  description: string;
  image?: string | null;
  // og:image when it should differ from `image` (Spec 7 share card); `image`
  // still feeds JSON-LD so structured data keeps the record's own picture.
  ogImage?: string | null;
  url: string;
  type?: "website" | "article";
  // schema.org object; "@context", url and image are filled in by serveWithMeta.
  jsonLd?: Record<string, unknown>;
  // Emitted as a BreadcrumbList; hrefs are resolved against url.
  breadcrumbs?: { name: string; href: string }[];
  // Emitted as a FAQPage (data-written Q&A only).
  faq?: { q: string; a: string }[];
  // e.g. "noindex" for pages whose content (AI answers) must not be indexed.
  robots?: string;
  // Share-preview text (og:description) when it should differ from the search
  // snippet; defaults to description. Spec 7: the TL;DR one-liner.
  ogDescription?: string;
}

// `<` escaped so user text can't close the script element.
const ldScript = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

// Canonical origin is pinned to the production host (Hector 2026-11-07,
// option A): this same build also serves the realufo.dawnstudio.app mirror,
// and building canonical/og:url/JSON-LD from the request origin let Google
// pick the mirror as canonical for /browse, /cases and /map. Every host
// this build serves declares realufo.org as the canonical home.
export const CANONICAL_ORIGIN = "https://realufo.org";

// Replaces the `<!--META-->…<!--/META-->` default block (or a bare
// `<!--META-->` placeholder) in `html` with per-route <title> +
// description + OpenGraph/Twitter tags + JSON-LD. All interpolated values are
// HTML-escaped. Also strips any pre-existing static `<title>` so the injected
// title is the only one left (the FIRST <title> wins for document.title). If
// the placeholder isn't present, html is returned unchanged (aside from that
// title strip).

export function injectMeta(html: string, m: MetaInput): string {
  const t = esc(m.title);
  const d = esc(snippet(m.description || DEFAULT_DESCRIPTION));
  const od = m.ogDescription ? esc(snippet(m.ogDescription)) : d;
  const u = esc(m.url);
  const og = m.ogImage || m.image;
  const img = og ? esc(og) : "";
  const tags = [
    `<title>${t} · RealUFO</title>`,
    `<meta name="description" content="${d}">`,
    `<link rel="canonical" href="${u}">`,
    m.robots && `<meta name="robots" content="${esc(m.robots)}">`,
    `<meta property="og:site_name" content="RealUFO">`,
    `<meta property="og:type" content="${m.type ?? "article"}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${od}">`,
    `<meta property="og:url" content="${u}">`,
    img && `<meta property="og:image" content="${img}">`,
    // Only the site card has a size we know; a wrong size is worse than none.
    og === shareCard() && `<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`,
    img && `<meta property="og:image:alt" content="${og === shareCard() ? "RealUFO: declassified UAP archive" : t}">`,
    `<meta name="twitter:card" content="${img ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:site" content="@realufo_org">`,
    // Twitter falls back to the OG tags when its own are absent, but the
    // explicit set is what the 2026-11-05 template sweep found missing on
    // every page type — mirror the OG values so shares render the same
    // everywhere with no fallback dependence.
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${od}">`,
    img && `<meta name="twitter:image" content="${img}">`,
    m.jsonLd && ldScript(m.jsonLd),
    m.breadcrumbs &&
      ldScript({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: m.breadcrumbs.map((b, i) => ({
          "@type": "ListItem", position: i + 1, name: b.name, item: new URL(b.href, m.url).href,
        })),
      }),
    m.faq?.length &&
      ldScript({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: m.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      }),
  ]
    .filter(Boolean)
    .join("\n");
  const withoutStaticTitle = html.replace(/<title>.*?<\/title>/is, "");
  // Function replacement: a string replacement would expand `$&`/`$'` in titles.
  return withoutStaticTitle.replace(/<!--META-->(?:[\s\S]*?<!--\/META-->)?/, () => tags);
}

// Site share card (web/public/og.png) for pages without their own image.
// Served from the canonical origin so share previews never point at a mirror.
const shareCard = () => `${CANONICAL_ORIGIN}/og.png`;
// Surge readiness (GOAT audit 2026-12-23): pre-rendered pages are identical
// for every visitor, so let the edge serve them for 5 min (stale-while-
// revalidate a day) instead of invoking the Worker per navigation on event
// day. Browsers still revalidate (max-age=0), deploys purge the zone, and
// page data itself is already colo-cached for an hour — 5 min of edge
// staleness on related lists is the same trade PAGE_TTL already makes.
// 404s are never edge-cached: a just-ingested doc must not 404 from cache.
const htmlResponse = (body: string, status = 200, fresh = false) =>
  new Response(body, {
    status,
    headers: {
      "content-type": "text/html;charset=utf-8",
      "cache-control":
        status !== 200 ? "no-store" : `public, max-age=0, s-maxage=300${fresh ? "" : ", stale-while-revalidate=86400"}`,
    },
  });

// page.boot: JSON the SPA takes as first-render data (e.g. useFeed's
// initialData). `<` is unicode-escaped so no `</script>` can break out.
const injectBoot = (html: string, boot: unknown) =>
  html.replace(
    "</body>",
    () => `<script id="boot-data" type="application/json">${JSON.stringify(boot).replace(/</g, "\\u003c")}</script></body>`
  );

// Real 404 status (no soft-404s in search); the SPA still boots and shows its own not-found screen.
const notFound = (html: string, url: URL) =>
  htmlResponse(
    injectMeta(html, { title: "Page not found", description: DEFAULT_DESCRIPTION, url: CANONICAL_ORIGIN + url.pathname, type: "website", robots: "noindex" }),
    404
  );

const PAGE_TTL = 3600;

// Caches the loaded page data (meta + body JSON) per path, so D1 runs at most
// once per path per colo per hour. Data, not HTML: the current index.html is
// re-read every request, so a deploy's new bundle hash is never stale.
// Pathname-only key so query strings can't bust it; misses aren't cached.
// Routes that vary the render on a query param (hub ?page=N) pass a
// cacheSuffix so each variant gets its own memo entry.
// ponytail: crawlers may see up to 1h-old related lists / replies; humans get
// fresh data from the SPA's API calls. Purge or shorten PAGE_TTL if that matters.
async function cachedPage(url: URL, load: () => Promise<Page | null>, cacheSuffix = ""): Promise<Page | null> {
  // A noStore or fresh page goes out but isn't cached: returning null from the
  // memo's loader skips the store.
  let fallback: Page | null = null;
  const page = await cachedJson(`${url.origin}/__page${url.pathname}${cacheSuffix}`, async () => {
    const p = await load();
    if (p?.noStore || p?.fresh) {
      fallback = p;
      return null;
    }
    return p;
  }, PAGE_TTL);
  return page ?? fallback;
}

const shell = async (env: Env, url: URL) => (await env.ASSETS.fetch(new Request(new URL("/index.html", url)))).text();

// GET on a pre-rendered SPA route (lib/pages.ts ROUTES) → the built index.html
// with per-route <head> meta and a plain-HTML body in #root, whatever the
// Accept header (share scrapers often send */*). Entity not found, or a path
// that is neither a route nor a file (the assets SPA fallback answers those
// with index.html) → 404 + noindex. D1 error → plain shell, 200. Everything
// else goes straight to env.ASSETS.
export async function serveWithMeta(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "GET") {
    // "/archive/" and "/archive" would otherwise be two URLs for one page.
    if (url.pathname.length > 1 && url.pathname.endsWith("/"))
      return Response.redirect(url.origin + url.pathname.replace(/\/+$/, "") + url.search, 301);
    for (const r of ROUTES) {
      const match = r.pattern.exec({ pathname: url.pathname });
      const params = match && decodedGroups(match);
      if (!params) continue;
      const html = await shell(env, url);
      let page: Page | null = null;
      try {
        page = await cachedPage(url, () => r.load(env, params, url), r.cacheKey ? `?${r.cacheKey(url)}` : "");
      } catch (e) {
        // D1 trouble must not take the SPA shell down; the SPA shows its own errors.
        console.error("pre-render failed", url.pathname, e);
        return htmlResponse(html);
      }
      if (!page) return notFound(html, url);
      // Query strings (archive filters, fbclid) never make a separate canonical page.
      const canonical = CANONICAL_ORIGIN + (page.canonicalPath ?? url.pathname);
      const image = page.meta.image || shareCard();
      const jsonLd = page.meta.jsonLd && { "@context": "https://schema.org", ...page.meta.jsonLd, url: canonical, image };
      // /ask?q= shows a live AI answer nobody reviewed (AI answers can be wrong): never indexed.
      // Decided here, not in the loader: the page memo is keyed by path, query ignored.
      const robots = url.pathname === "/ask" && url.searchParams.has("q") ? "noindex" : page.meta.robots;
      const out = injectBody(injectMeta(html, { ...page.meta, robots, image, url: canonical, jsonLd }), page.body, page.footer);
      return htmlResponse(page.boot === undefined ? out : injectBoot(out, page.boot), 200, page.fresh);
    }
    const res = await env.ASSETS.fetch(req);
    if (url.pathname !== "/index.html" && res.headers.get("content-type")?.startsWith("text/html")) return notFound(await res.text(), url);
    return res;
  }
  return env.ASSETS.fetch(req);
}
