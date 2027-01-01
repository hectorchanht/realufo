// Poteto budget gate (Dawn-Poteto-Standard, Hector 2026-12-28): first download
// and service-worker precache, gzip, measured from the real build output.
// Over budget = build fails, not a warning. Budgets ratchet DOWN only: when a
// diet lands, lower the number in the same change; raising one needs a reason
// in the commit message naming the user value bought with the kilobytes.
//
// 2026-12-31: composer + media viewer load after the page (they now sit on the kit
// Dialog): first 350.4 -> 317.2 KB gz, precache 381.7 -> 348.0.
// 2026-12-31: Doc route went lazy (index.html modulepreloads its chunk graph
// on /doc/* landings): first 430.8 -> 350.7 KB gz, precache 462.7 -> 382.0;
// budgets below are measured +2% headroom.
// Measured 2026-12-28 before the diet: first 460.6 KB gz, precache 897.6 KB gz.
// After (latin/latin-ext woff2-only fonts + entry-graph-only precache) the
// budgets below sit just above the new measured size and well below the old.
import { bundleSize } from "./bundle-size.mjs";

const BUDGETS = {
  // dist/index.html + entry JS/CSS graph (what a first visit downloads to run).
  firstDownloadGz: 322_000,
  // What the service worker precaches on install (entry graph + 2 latin faces).
  precacheGz: 354_000,
};

const dist = new URL("../dist/", import.meta.url).pathname;
const { first, precache } = bundleSize(dist);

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
