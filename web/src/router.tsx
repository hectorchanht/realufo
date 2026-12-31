// react-router route table. `routes` is exported separately from `router` so
// tests can feed the exact same RouteObject[] into `createMemoryRouter`
// instead of re-declaring the tree (see web/src/tests/util.tsx).
import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { restoreLastRoute } from "./lib/resumeRoute";
import { AppShell } from "./components/AppShell";
import Feed from "./screens/Feed";
import NotFound from "./screens/NotFound";
import { RouteError } from "./components/RouteError";
import type { ComponentType } from "react";
import type { HubKind } from "./api/types";

// Feed (the landing page) ships in the main bundle; every other screen is its
// own chunk, fetched on first visit, so the homepage doesn't download the map,
// Ask, Shorts, etc. up front. Doc (where search traffic lands) is lazy too
// since 2026-12-31: it alone was ~80 KB gz of the entry graph. The landing
// round trip that kept it eager (aacdaa8) is avoided by index.html, which
// modulepreloads the Doc chunk graph in parallel when the URL is /doc/*
// (chunk list injected at build time, see vite.config.ts docPreload).
const screen = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});
const hub = (kind: HubKind) => async () => {
  const { default: Hub } = await import("./screens/Hub");
  return { element: <Hub kind={kind} /> };
};

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    // Crash in the shell itself: our reload screen, not react-router's developer page.
    errorElement: <RouteError />,
    children: [
      {
        // Pathless: errors (e.g. a stale lazy chunk) render inside the shell, nav intact.
        errorElement: <RouteError />,
        children: [
          { path: "/", element: <Feed /> },
          { path: "/archive", lazy: screen(() => import("./screens/Archive")) },
          { path: "/archive/:country", lazy: screen(() => import("./screens/CountryArchive")) },
          { path: "/ask", lazy: screen(() => import("./screens/Ask")) },
          { path: "/ask/:id", lazy: screen(() => import("./screens/AskShared")) },
          { path: "/doc/:id", lazy: screen(() => import("./screens/Doc")) },
          { path: "/shorts/:id", lazy: screen(() => import("./screens/Shorts")) },
          { path: "/clips", lazy: screen(() => import("./screens/Clips")) },
          { path: "/clips/:id", lazy: screen(() => import("./screens/Clips")) },
          { path: "/boards", lazy: screen(() => import("./screens/Boards")) },
          { path: "/board/:slug", lazy: screen(() => import("./screens/Board")) },
          { path: "/thread/:id", lazy: screen(() => import("./screens/Thread")) },
          { path: "/cases", lazy: screen(() => import("./screens/Cases")) },
          { path: "/case/:slug", lazy: screen(() => import("./screens/Case")) },
          { path: "/map", lazy: screen(() => import("./screens/Map")) },
          { path: "/map/:place", lazy: screen(() => import("./screens/Map")) },
          { path: "/timeline", lazy: screen(() => import("./screens/Timeline")) },
          { path: "/timeline/:year", lazy: screen(() => import("./screens/Timeline")) },
          { path: "/browse", lazy: screen(() => import("./screens/Browse")) },
          { path: "/releases", lazy: screen(() => import("./screens/Releases")) },
          { path: "/shelf", lazy: screen(() => import("./screens/Shelf")) },
          { path: "/newsletter", lazy: screen(() => import("./screens/Newsletter")) },
          { path: "/podcast", lazy: screen(() => import("./screens/Podcast")) },
          { path: "/privacy", lazy: screen(() => import("./screens/Privacy")) },
          { path: "/terms", lazy: screen(() => import("./screens/Terms")) },
          { path: "/developers", lazy: screen(() => import("./screens/Developers")) },
          { path: "/about", lazy: screen(() => import("./screens/About")) },
          { path: "/contact", lazy: screen(() => import("./screens/Contact")) },
          { path: "/faq", lazy: screen(() => import("./screens/Faq")) },
          { path: "/glossary", lazy: screen(() => import("./screens/Glossary")) },
          { path: "/pursue", lazy: screen(() => import("./screens/Pursue")) },
          { path: "/real-ufo", lazy: screen(() => import("./screens/RealUfo")) },
          { path: "/disclosure", lazy: screen(() => import("./screens/Disclosure")) },
          { path: "/foia", lazy: screen(() => import("./screens/Foia")) },
          { path: "/sites", lazy: screen(() => import("./screens/Sites")) },
          { path: "/strange", lazy: screen(() => import("./screens/Strange")) },
          { path: "/compare", lazy: screen(() => import("./screens/Compare")) },
          { path: "/leaderboard", lazy: screen(() => import("./screens/Leaderboard")) },
          { path: "/notifications", lazy: screen(() => import("./screens/Notifications")) },
          { path: "/mod", lazy: screen(() => import("./screens/ModQueue")) },
          { path: "/release/:slug", lazy: hub("release") },
          { path: "/topic/:slug", lazy: hub("topic") },
          { path: "/agency/:slug", lazy: hub("agency") },
          { path: "/location/:slug", lazy: hub("location") },
          { path: "/decade/:slug", lazy: hub("decade") },
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
];

// Installed PWA cold start at start_url: resume the last page *before* the
// router below snapshots window.location (see lib/resumeRoute.ts).
restoreLastRoute();

export const router = createBrowserRouter(routes);
