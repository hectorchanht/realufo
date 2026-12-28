// Pure request routing for the service worker (sw.js loads it with importScripts).
// Classic script, not an ES module: module service workers are patchy on older
// Safari/Firefox. Tested in web/src/tests/swRoute.test.ts against a fake `self`.
(function (self) {
  var CDN = "https://assets.realufo.org";
  var CACHES = ["ru-shell", "ru-assets", "ru-api", "ru-img"];
  // Reads that must always be live: Ask answers, file/upload streams, health.
  var API_SKIP = /^\/api\/(ask(\/|$)|asks\/|file\/|u\/|health$)/;

  // /doc/<id>/text is Worker-rendered (no SPA route): offline it would show NotFound.
  var NOT_PAGE = /^\/(api\/|__|[^/]+\.(xml|txt)$|doc\/[^/]+\/text\/?$)/;

  // → "navigate" | "asset" | "api" | "img" | null (null = browser handles it, SW stays out)
  self.swRoute = function (href, method, mode, origin) {
    if (method !== "GET") return null;
    var u = new URL(href);
    // Files/feeds (PDF iframes, rss, sitemap…) must not get the offline app shell.
    if (mode === "navigate") return u.origin === origin && !NOT_PAGE.test(u.pathname) ? "navigate" : null;
    if (u.origin === origin) {
      if (u.pathname.indexOf("/assets/") === 0) return "asset";
      if (u.pathname.indexOf("/api/") === 0 && !API_SKIP.test(u.pathname)) return "api";
      return null;
    }
    if (u.origin === CDN && /^\/(thumbs|cards)\//.test(u.pathname)) return "img";
    return null;
  };

  self.swOwnCache = function (name) {
    return CACHES.indexOf(name) !== -1;
  };

  // Vite build manifest → the entry graph only (Poteto diet 2026-12-28): the
  // shell a first visit needs offline. Lazy route chunks and the rest of the
  // font subsets are NOT precached — the "asset" route above cache-firsts them
  // on first real use, so a first install no longer downloads every screen and
  // every font weight up front. The two latin faces main.tsx preloads ride
  // along; other assets wait until a glyph actually needs them.
  var PRELOAD_FONTS = /(space-grotesk-latin-400|jetbrains-mono-latin-500)-normal-[^.]+\.woff2$/;
  self.swPrecache = function (manifest) {
    var out = {}, seen = {};
    (function walk(key) {
      if (seen[key] || !manifest[key]) return;
      seen[key] = true;
      var e = manifest[key];
      [e.file].concat(e.css || []).forEach(function (f) { if (f) out["/" + f] = true; });
      (e.assets || []).forEach(function (f) { if (PRELOAD_FONTS.test(f)) out["/" + f] = true; });
      (e.imports || []).forEach(walk);
    })("index.html");
    return Object.keys(out);
  };
})(self);
