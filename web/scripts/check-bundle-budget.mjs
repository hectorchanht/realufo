// Poteto budget gate (Dawn-Poteto-Standard, Hector 2026-12-28): first download
// and service-worker precache, gzip, measured from the real build output.
// Over budget = build fails, not a warning. Budgets ratchet DOWN only: when a
// diet lands, lower the number in the same change; raising one needs a reason
// in the commit message naming the user value bought with the kilobytes.
//
// Measured 2026-12-28 before the diet: first 460.6 KB gz, precache 897.6 KB gz.
// After (latin/latin-ext woff2-only fonts + entry-graph-only precache) the
// budgets below sit just above the new measured size and well below the old.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const BUDGETS = {
  // dist/index.html + entry JS/CSS graph (what a first visit downloads to run).
  firstDownloadGz: 445_000,
  // What the service worker precaches on install (entry graph + 2 latin faces).
  precacheGz: 480_000,
};

const dist = new URL("../dist/", import.meta.url).pathname;
const gz = (file) => gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
const manifest = JSON.parse(readFileSync(join(dist, "asset-manifest.json"), "utf8"));

// Mirror of swPrecache in public/sw-route.js (entry graph; keep in sync —
// web/src/tests/swRoute.test.ts pins the SW side).
const PRELOAD_FONTS = /(space-grotesk-latin-400|jetbrains-mono-latin-500)-normal-[^.]+\.woff2$/;
const graph = new Set();
const seen = new Set();
(function walk(key) {
  if (seen.has(key) || !manifest[key]) return;
  seen.add(key);
  const e = manifest[key];
  [e.file, ...(e.css ?? [])].forEach((f) => f && graph.add(f));
  (e.imports ?? []).forEach(walk);
})("index.html");

const first = gz("index.html") + [...graph].reduce((n, f) => n + gz(f), 0);
const precacheFiles = new Set(graph);
for (const f of manifest["index.html"].assets ?? []) if (PRELOAD_FONTS.test(f)) precacheFiles.add(f);
const precache = [...precacheFiles].reduce((n, f) => n + gz(f), 0);

let failed = false;
for (const [name, value, budget] of [
  ["first download", first, BUDGETS.firstDownloadGz],
  ["sw precache", precache, BUDGETS.precacheGz],
]) {
  const kb = (n) => `${(n / 1000).toFixed(1)} KB gz`;
  console.log(`bundle-budget: ${name} ${kb(value)} / budget ${kb(budget)}`);
  if (value > budget) {
    console.error(`bundle-budget: FAIL — ${name} is ${kb(value - budget)} over. Diet first, or raise the budget with the user value named in the commit.`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
