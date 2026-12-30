// What a first visit downloads and what the service worker precaches, gzip bytes, measured from the real build output.
// One measure for the build gate (check-bundle-budget.mjs) and the verify run (scripts/verify.mjs).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

// Mirror of swPrecache in public/sw-route.js (entry graph; keep in sync —
// web/src/tests/swRoute.test.ts pins the SW side).
const PRELOAD_FONTS = /(space-grotesk-latin-400|jetbrains-mono-latin-500)-normal-[^.]+\.woff2$/;

/** @returns {{ graph: Set<string>, first: number, precache: number }} graph = the entry's JS/CSS files */
export function bundleSize(dist) {
  const gz = (file) => gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
  const manifest = JSON.parse(readFileSync(join(dist, "asset-manifest.json"), "utf8"));
  const graph = new Set();
  const seen = new Set();
  (function walk(key) {
    if (seen.has(key) || !manifest[key]) return;
    seen.add(key);
    const e = manifest[key];
    [e.file, ...(e.css ?? [])].forEach((f) => f && graph.add(f));
    (e.imports ?? []).forEach(walk);
  })("index.html");
  const precacheFiles = new Set(graph);
  for (const f of manifest["index.html"].assets ?? []) if (PRELOAD_FONTS.test(f)) precacheFiles.add(f);
  return {
    graph,
    first: gz("index.html") + [...graph].reduce((n, f) => n + gz(f), 0),
    precache: [...precacheFiles].reduce((n, f) => n + gz(f), 0),
  };
}
