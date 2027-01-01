import type { Env } from "./env";
import { CASE_STORY_TEXT } from "./lib/caseStoryText";
import { on, dispatch } from "./router";
import { sameSecret } from "./lib/secret";
import { error, json } from "./lib/json";
import { health } from "./routes/health";
import { shelfQueueApi } from "./routes/shelf";
import { bootstrap } from "./routes/bootstrap";
import { feed } from "./routes/feed";
import { shorts, likeShort } from "./routes/shorts";
import { listRecords, getRecord, recordFacets } from "./routes/records";
import { timeline } from "./routes/timeline";
import { viewFile } from "./routes/file";
import { viewUpload } from "./routes/upload";
import { listComments, addComment, listCaseComments, addCaseComment } from "./routes/comments";
import { recordStarter } from "./routes/starter";
import { boardThreads } from "./routes/boards";
import { getThread, createThread, searchThreads } from "./routes/threads";
import { createPost } from "./routes/posts";
import { reportContent, appealContent, modQueue, modAction } from "./routes/moderation";
import { toggleVote } from "./routes/votes";
import { castVerdict } from "./routes/verdicts";
import { getPoll, castPoll } from "./routes/polls";
import { getCase } from "./routes/cases";
import { serveWithMeta } from "./lib/meta";
import { ask, askModels, recentAsks, setAskPublic, getSharedAsk } from "./routes/ask";
import { sitemap, sitemapIndex, sitemapSection, type SitemapSection } from "./routes/sitemap";
import { rss } from "./routes/rss";
import { llms, llmsFull } from "./routes/llms";
import { recordText } from "./routes/text";
import { hubsIndex, getHub } from "./routes/hubs";
import { releasesApi } from "./routes/releases";
import { spaceNewsApi, topicImagesApi } from "./routes/topPicks";
import { tgWebhook } from "./routes/tg";
import { jobRoute } from "./routes/job";
import { gateOn, queue, sweepStuck } from "./lib/gate";
import { contentTick } from "./lib/contentTick";
import { stage, tick } from "./lib/xbot";
import { nextCandidate } from "./lib/xpick";
import { tick as socialTick } from "./lib/social/tick";
import { pollTick } from "./lib/xpoll";
import { pushNewFiles, pushDaily } from "./lib/push";
import { pushConfig, subscribe, setPrefs, unsubscribe, pushMe, getFollow, toggleFollow, mergeFollows } from "./routes/push";
import { emailNewFiles } from "./lib/email";
import { emailCaseOfWeek } from "./lib/emailCase";
import { emailSubscribe, emailConfirm, emailUnsubscribe, newsletterIssues } from "./routes/email";
import { podcastEpisodes, podcastAudio, podcastFeedXml } from "./routes/podcast";
import { v1ListRecords, v1GetRecord, v1RecordText, v1Archives, v1Releases, v1Cases, v1GetCase, v1Shorts, v1Hubs, v1GetHub, v1Usage, v1OpenAPI, v1Preflight } from "./routes/v1";
import { createWebhookRoute, getWebhookRoute, deleteWebhookRoute } from "./routes/webhooks";
import { webhookTick } from "./lib/webhooks";
import { badge, card } from "./routes/embed";
import { hashAssets, hashBackfillTick } from "./routes/hashbackfill";
import { pruneRateEvents } from "./lib/ratelimit";
import { getCountry } from "./routes/country";
import { eventStatus, eventFlip, eventSocial } from "./routes/event";
import { getEventState, eventBannerHtml, lightweightHomeHtml, eventCacheControl } from "./lib/eventMode";

on("GET", "/api/health", health);
on("GET", "/api/shelf/queue", shelfQueueApi);
on("GET", "/api/bootstrap", bootstrap);
on("GET", "/api/feed", feed);
on("GET", "/api/shorts", shorts);
on("GET", "/api/ask", ask);
on("POST", "/api/ask", ask);
on("POST", "/api/ask/models", askModels);
on("GET", "/api/event", eventStatus);
on("GET", "/api/ask/recent", recentAsks);
on("POST", "/api/ask/:id/public", setAskPublic);
on("GET", "/api/asks/:id", getSharedAsk);
on("GET", "/api/records", listRecords);
on("GET", "/api/records/facets", recordFacets);
on("GET", "/api/timeline", timeline);
on("GET", "/api/hubs", hubsIndex);
on("GET", "/api/hubs/:kind/:slug", getHub);
on("GET", "/api/releases", releasesApi);
on("GET", "/api/top-picks/space-news", spaceNewsApi);
on("GET", "/api/top-picks/images", topicImagesApi);
on("GET", "/api/records/:id", getRecord);
on("GET", "/api/records/:id/text", recordText);
on("GET", "/api/file/:id", viewFile);
on("GET", "/api/u/:name", viewUpload);
on("GET", "/api/records/:id/comments", listComments);
on("POST", "/api/records/:id/comments", addComment);
on("GET", "/api/records/:id/starter", recordStarter);
on("POST", "/api/records/:id/starter", recordStarter);
on("POST", "/api/records/:id/verdict", castVerdict);
on("GET", "/api/articles/:slug/poll", getPoll);
on("POST", "/api/articles/:slug/poll", castPoll);
on("GET", "/api/boards/:id/threads", boardThreads);
on("GET", "/api/threads", searchThreads);
on("GET", "/api/threads/:id", getThread);
on("POST", "/api/threads", createThread);
on("POST", "/api/threads/:id/posts", createPost);
on("POST", "/api/votes", toggleVote);
on("POST", "/api/mod/report", reportContent);
on("POST", "/api/mod/appeal", appealContent);
on("GET", "/api/mod/queue", modQueue);
on("POST", "/api/mod/action", modAction);
on("POST", "/api/shorts/:id/like", likeShort);
on("GET", "/api/cases/:slug", getCase);
on("GET", "/api/country/:slug", getCountry);
on("GET", "/api/cases/:slug/comments", listCaseComments);
on("POST", "/api/cases/:slug/comments", addCaseComment);
on("GET", "/api/push/config", pushConfig);
on("POST", "/api/push/subscribe", subscribe);
on("POST", "/api/push/prefs", setPrefs);
on("POST", "/api/push/unsubscribe", unsubscribe);
on("GET", "/api/push/me", pushMe);
on("POST", "/api/email/subscribe", emailSubscribe);
on("GET", "/api/email/confirm", emailConfirm);
on("GET", "/api/email/unsubscribe", emailUnsubscribe);
on("GET", "/api/newsletter/issues", newsletterIssues);
on("GET", "/api/podcast/episodes", podcastEpisodes);
on("GET", "/api/podcast/audio/:slug", podcastAudio);
on("GET", "/api/follows", getFollow);
on("POST", "/api/follows", toggleFollow);
on("POST", "/api/follows/merge", mergeFollows);

// Public Developer API v1 (read-only, keyless, CORS-open). See worker/routes/v1.ts.
on("GET", "/api/v1/openapi.json", v1OpenAPI);
on("GET", "/api/v1/records", v1ListRecords);
on("GET", "/api/v1/records/:id", v1GetRecord);
on("GET", "/api/v1/records/:id/text", v1RecordText);
on("GET", "/api/v1/archives", v1Archives);
on("GET", "/api/v1/releases", v1Releases);
on("GET", "/api/v1/cases", v1Cases);
on("GET", "/api/v1/cases/:slug", v1GetCase);
on("GET", "/api/v1/shorts", v1Shorts);
on("GET", "/api/v1/hubs", v1Hubs);
on("GET", "/api/v1/hubs/:kind/:slug", v1GetHub);
on("GET", "/api/v1/usage", v1Usage);
on("POST", "/api/v1/webhooks", createWebhookRoute);
on("GET", "/api/v1/webhooks/:id", getWebhookRoute);
on("DELETE", "/api/v1/webhooks/:id", deleteWebhookRoute);

// X bot first (Spec 4; FEATURE_X gates it), then mirror to other platforms (Spec 5;
// FEATURE_SOCIAL_* gate it). Social failing never affects X.
async function runTick(env: Env) {
  const logErr = (who: string) => (e: unknown) => console.log(JSON.stringify({ [who]: true, crashed: String(e).slice(0, 300) }));
  await pruneRateEvents(env).catch(logErr("pruneRate")); // privacy page: IP hashes go within two days
  await sweepStuck(env).catch(logErr("gate")); // early, and independent of FEATURE_X
  await contentTick(env).catch(logErr("contentGate")); // Telegram portal producers: staged records + one short/day
  await tick(env).catch(logErr("xbot"));
  await socialTick(env).catch(logErr("social"));
  await pollTick(env).catch(logErr("xpoll"));
  await pushNewFiles(env).catch(logErr("pushFiles"));
  await pushDaily(env).catch(logErr("pushDaily"));
  await webhookTick(env).catch(logErr("webhooks")); // public API v1 event fan-out
  await emailNewFiles(env).catch(logErr("emailFiles"));
  await emailCaseOfWeek(env).catch(logErr("emailCase"));
  await hashBackfillTick(env).catch(logErr("hashbackfill")); // SHA-256 backfill: self-terminates at 0 remaining
}

// POST /__tick (Authorization: Bearer ADMIN_TOKEN): one cron tick on demand, for
// scripts/publish.sh. ?force=ID sets X_FORCE_PICK for this call only; ?showcase=ID&text=…
// sets X_FORCE_SHOWCASE/X_SHOWCASE_TEXT. Same work and
// budgets as the cron. Unset ADMIN_TOKEN = endpoint off (404). With FEATURE_GATE=on,
// force/showcase only queue a Telegram preview and answer { ok, job }.
async function manualTick(req: Request, env: Env) {
  const token = env.ADMIN_TOKEN;
  const auth = req.headers.get("authorization") ?? "";
  if (!token || req.method !== "POST" || !(await sameSecret(auth, `Bearer ${token}`))) return error(404, "not found");
  const q = new URL(req.url).searchParams;
  const over: Partial<Env> = {};
  if (q.get("force")) over.X_FORCE_PICK = q.get("force")!;
  if (q.get("showcase")) Object.assign(over, { X_FORCE_SHOWCASE: q.get("showcase")!, X_SHOWCASE_TEXT: q.get("text") ?? "" });
  if (over.X_FORCE_PICK || over.X_FORCE_SHOWCASE) {
    if (gateOn(env)) {
      // gate: an operator post becomes a Telegram preview; the owner's ✅ posts it. job null = nothing queued
      // (a preview already waits, record not live or already posted, or over budget)
      const e = { ...env, ...over }, now = new Date();
      const c = await nextCandidate(e, now);
      const d = c && (await stage(e, c, now));
      const j = c && d ? await queue(e, c, d) : null;
      return json({ ok: true, job: j?.id ?? null });
    }
    over.FEATURE_X = "on"; // gate off: operator post = the user's OK for that item, even while the bot is paused
  }
  await runTick({ ...env, ...over });
  return json({ ok: true });
}

// Record ids fixed after they went live (old → new); their old URLs keep working.
// DOW-UAP: ingest cut "DOW-UAP-PR057a" short (crawler/ingest/mapping.py _CODE).
const RENAMED: Record<string, string> = { "DOW-UAP": "DOW-UAP-PR057a" };
const RENAMED_PATH = /^\/(doc|shorts)\/([^/]+)(\/text)?$/;
// The 49 Pentagon Papers volumes (not UFO files, scraped by mistake) were removed 2026-10-03.
const PENTAGON_PAPERS = /^\/doc\/NARA-Pentagon-Papers-[^/]+(\/text)?$/;

// Phased 301-merge (2026-12-16): all inflow grouped into realufo.org.
// Country archives migrated to /archive/<country> (lib/countryArchives.ts);
// release.realufo.org now 301s every page here and only keeps serving files.
const COUNTRY_ARCHIVES = ["argentina", "brazil", "canada", "chile", "geipan", "italy", "peru", "spain", "uk", "nz", "uruguay"];
const OVERVIEW_TARGETS: Record<string, string> = {
  "aaro-overview": "/agency/aaro",
  "nasa-overview": "/agency/nasa",
  "nara-overview": "/agency/nara",
  ...Object.fromEntries(COUNTRY_ARCHIVES.map((c) => [`${c}-overview`, `/archive/${c}`])),
};
// Legacy static pages with native equivalents: bare path → native target,
// query string preserved. /foia and /glossary are native pages too
// (see pages.ts), not redirects.
const NATIVE_BARE: Record<string, string> = {
  aaro: "/agency/aaro",
  nasa: "/agency/nasa",
  nara: "/agency/nara",
  stories: "/cases",
  search: "/archive",
  whatsnew: "/releases",
  ...Object.fromEntries(COUNTRY_ARCHIVES.map((c) => [c, `/archive/${c}`])),
};
const LEGACY_PATH = /^\/(argentina|brazil|canada|chile|geipan|italy|nara|peru|spain|uk|nz|uruguay)(\/|$)/;
// Legacy file assets (PDFs/images) still live on the release host; only
// pages moved. File URLs keep resolving there instead of landing on a page.
const LEGACY_FILE = /\.(pdf|png|jpe?g|gif|svg|webp|json|xml|mp4|mp3)$/i;

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return withSecurityHeaders(await handleFetch(req, env, ctx));
    } catch (e) {
      // Transient D1 overload (e.g. "D1 DB is overloaded. Requests queued for too
      // long."): retry once after a short backoff instead of surfacing an uncaught
      // exception. Only safe for GET/HEAD — request bodies can't be replayed.
      if (isD1Overload(e) && (req.method === "GET" || req.method === "HEAD")) {
        await new Promise((r) => setTimeout(r, 800));
        try {
          return withSecurityHeaders(await handleFetch(req, env, ctx));
        } catch {
          // fall through to the 500 below
        }
      }
      console.error("fetch uncaught", e instanceof Error ? e.message : e);
      return withSecurityHeaders(error(500, "internal error"));
    }
  },
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runTick(env));
  },
} satisfies ExportedHandler<Env>;

// Baseline security headers on every response (HTML, API, assets, feeds).
// Deliberately NO X-Frame-Options / frame-ancestors: /embed/badge and
// /embed/card/:id are designed to be iframed by third-party sites (see the
// Developers page), so framing restrictions would break a feature. No CSP
// either: inline scripts + third-party beacons/embeds need a report-only
// phase first, not a blind enforce.
const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};
function withSecurityHeaders(res: Response): Response {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!h.has(k)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// D1 overload signatures worth one retry: the database was momentarily saturated,
// not a query bug. Matches "D1 DB is overloaded. Requests queued for too long."
const isD1Overload = (e: unknown): boolean => {
  const m = e instanceof Error ? e.message : String(e);
  return /D1.*overload|overload.*D1|D1_ERROR/i.test(m);
};

async function handleFetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.hostname.startsWith("www.")) return Response.redirect(`https://${url.hostname.slice(4)}${url.pathname}${url.search}`, 301);
    // The old static site's realufo.org URLs are still in search indexes;
    // since the 2026-12-16 merge they all land on native pages (below). /map, /timeline, /about, /contact, /faq,
    // /glossary and /foia are native pages now (2026-10-07); bare /aaro, /nasa,
    // /stories, /search and /whatsnew fold into their native equivalents below.
    // Stories folded into case pages (spec 2026-10-03-realufo-case-stories-design):
    // straight to /case, no apex → subdomain → apex chain.
    const moved = /^\/stories\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1];
    if (moved && Object.hasOwn(CASE_STORY_TEXT, moved)) return Response.redirect(`${url.origin}/case/${moved}`, 301);
    // Overviews folded into agency hubs / country archives (2026-12-16 merge).
    if (moved && Object.hasOwn(OVERVIEW_TARGETS, moved)) return Response.redirect(`${url.origin}${OVERVIEW_TARGETS[moved]}`, 301);
    // Bare legacy paths with native equivalents go native (query preserved).
    const bare = /^\/([a-z]+)\/?$/.exec(url.pathname)?.[1];
    const nativeTarget = bare && NATIVE_BARE[bare];
    if (nativeTarget) return Response.redirect(`${url.origin}${nativeTarget}${url.search}`, 301);
    // Legacy *.html document paths: the release subdomain answers every
    // path with the same SPA shell (200, identical bytes), so a 301 there
    // reads to Google as a soft 404 (GSC, 2026-11-05: all 16 soft 404s are
    // legacy paths). Send the ones with native equivalents to the native
    // page, and the rest of the legacy .html space to the archive, BEFORE
    // the generic legacy redirect below can bounce them to the shell.
    if (/^\/uk\/rendlesham\.html$/i.test(url.pathname)) return Response.redirect(`${url.origin}/case/rendlesham`, 301);
    if (/^\/nara\/mantell\.html$/i.test(url.pathname)) return Response.redirect(`${url.origin}/case/mantell`, 301);
    // Legacy file assets stay on the release host (pages moved, files didn't).
    if ((LEGACY_PATH.test(url.pathname) || /^\/(aaro|nasa)\//.test(url.pathname)) && LEGACY_FILE.test(url.pathname)) {
      return Response.redirect(`https://release.realufo.org${url.pathname}${url.search}`, 301);
    }
    if (/^\/nara\//i.test(url.pathname)) return Response.redirect(`${url.origin}/agency/nara`, 301);
    // Deeper legacy subpages land on their native equivalent, never off-domain:
    // known case .html → /case/<slug>, country subpages → /archive/<country>,
    // aaro/nasa subpages → agency hub, unknown stories → /cases.
    const legacyCase = /^\/(?:aaro|nasa|argentina|brazil|canada|chile|geipan|italy|peru|spain|uk|nz|uruguay)\/([a-z0-9-]+)\.html$/i.exec(url.pathname)?.[1]?.toLowerCase();
    if (legacyCase && Object.hasOwn(CASE_STORY_TEXT, legacyCase)) return Response.redirect(`${url.origin}/case/${legacyCase}`, 301);
    const legacyCountry = LEGACY_PATH.exec(url.pathname)?.[1];
    if (legacyCountry) return Response.redirect(`${url.origin}/archive/${legacyCountry}`, 301);
    if (/^\/aaro\//.test(url.pathname)) return Response.redirect(`${url.origin}/agency/aaro`, 301);
    if (/^\/nasa\//.test(url.pathname)) return Response.redirect(`${url.origin}/agency/nasa`, 301);
    if (/^\/stories\//.test(url.pathname)) return Response.redirect(`${url.origin}/cases`, 301);
    const renamed = url.pathname.match(RENAMED_PATH);
    const to = renamed && RENAMED[renamed[2]]; // keys are plain ASCII: no decode (a bad % would throw)
    if (to) return Response.redirect(`${url.origin}/${renamed[1]}/${encodeURIComponent(to)}${renamed[3] ?? ""}${url.search}`, 301);
    // /shorts has no index page (only the /shorts/:id player): the Shorts list is the archive's Shorts filter.
    if (/^\/shorts\/?$/.test(url.pathname)) {
      url.searchParams.set("type", "shorts");
      return Response.redirect(`${url.origin}/archive?${url.searchParams}`, 301);
    }
    if (PENTAGON_PAPERS.test(url.pathname)) return Response.redirect("https://www.archives.gov/research/pentagon-papers", 301);
    if (url.pathname.startsWith("/api/v1/") && req.method === "OPTIONS") return v1Preflight();
    if (url.pathname.startsWith("/api/")) {
      const res = await dispatch(req, env, ctx);
      return res ?? error(404, "not found");
    }
    if (url.pathname === "/__tick") return manualTick(req, env);
    if (url.pathname === "/__event" && req.method === "POST") return eventFlip(req, env);
    if (url.pathname === "/__event/social" && req.method === "POST") return eventSocial(req, env);
    if (url.pathname === "/__hash-assets") return hashAssets(req, env);
    if (url.pathname === "/__tg") return tgWebhook(req, env);
    if (url.pathname === "/__job") return jobRoute(req, env);
    if (url.pathname === "/sitemap.xml") return sitemap(req, env);
    if (url.pathname === "/sitemap-index.xml") return sitemapIndex(req, env);
    const smSection = /^\/sitemap-(pages|hubs|docs|cases|threads)\.xml$/.exec(url.pathname)?.[1];
    if (smSection) return sitemapSection(req, env, smSection as SitemapSection);
    if (url.pathname === "/podcast/feed.xml") return podcastFeedXml();
    if (/^\/(rss(\.xml)?|feed(\.xml)?)$/.test(url.pathname)) return rss(req, env);
    if (url.pathname === "/llms.txt") return llms(req, env);
    if (url.pathname === "/llms-full.txt") return llmsFull(req, env);
    // Embeddable badge + record card (framable by design).
    if (url.pathname === "/embed/badge") return badge(req, env);
    const embedCard = url.pathname.match(/^\/embed\/card\/([^/]+)$/);
    if (embedCard) return card(req, env, { id: decodeURIComponent(embedCard[1]) });
    const docText = url.pathname.match(/^\/doc\/([^/]+)\/text$/);
    if (docText) return recordText(req, env, { id: decodeURIComponent(docText[1]) });
    // Event mode (plan §3.2/§3.3): L3 swaps in the lightweight homepage,
// L2/L3 inject the banner + longer edge cache profile. Flag off = untouched.
    if (req.method === "GET") {
      const event = await getEventState(env);
      if (event.active) {
        if (url.pathname === "/" && event.level === "L3")
          return new Response(lightweightHomeHtml(event), {
            headers: { "content-type": "text/html;charset=utf-8", "cache-control": eventCacheControl(event) },
          });
        const res = await serveWithMeta(req, env);
        if (res.headers.get("content-type")?.startsWith("text/html")) {
          const html = (await res.text()).replace(/<body[^>]*>/, (m) => m + eventBannerHtml(event));
          const h = new Headers(res.headers);
          if (res.status === 200) h.set("cache-control", eventCacheControl(event));
          return new Response(html, { status: res.status, headers: h });
        }
        return res;
      }
    }
    return serveWithMeta(req, env); // SPA + assets, with per-route meta/OG injection for deep links
}
