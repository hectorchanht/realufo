// Build-time StrangeDocs showcase snapshot (Hector 2026-12-24: "show more
// strange docs in realufo").
//
// Guardrail: ONLY verified + reviewed StrangeDocs records may surface on
// RealUFO. The feed (strangedocs.com/feed.xml) carries no status field and
// mixes in watch-* source-watcher items awaiting editorial review plus
// disputed/unproven claims, so every feed item is checked against its own
// doc page: the evidence status note must read "Confirmed by primary
// sources" and the id must not be a watch-/claim- record. Anything else is
// dropped — never shown, never linked.
//
// Output is a committed snapshot (web/src/lib/strangedocs-snapshot.json) so
// the site renders identically when strangedocs.com is unreachable; re-run
// this script to refresh. If the fetch fails entirely, the existing
// snapshot is left untouched.
import { writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FEED = "https://strangedocs.com/feed.xml";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "web/src/lib/strangedocs-snapshot.json");

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
};

export function parseFeed(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const item = m[1];
    const link = tag(item, "link");
    const id = link.match(/\/doc\/([^/]+)\//)?.[1] ?? "";
    return {
      id,
      title: tag(item, "title"),
      link,
      date: tag(item, "pubDate").slice(0, 10),
      summary: tag(item, "description"),
      topic: tag(item, "category"),
    };
  }).filter((i) => i.id && i.title && i.link.startsWith("https://strangedocs.com/doc/"));
}

// Verified + reviewed, per the doc page's own evidence status note.
export function isVerifiedPage(html, id) {
  if (!id || id.startsWith("watch-") || id.startsWith("claim-")) return false;
  const note = html.match(/status-note">Evidence status: ([^<]{0,80})/)?.[1] ?? "";
  return note.startsWith("Confirmed by primary sources");
}

async function main() {
  const feedRes = await fetch(FEED, { headers: { "user-agent": "realufo-strangedocs-snapshot" } });
  if (!feedRes.ok) throw new Error(`feed ${feedRes.status}`);
  const items = parseFeed(await feedRes.text());
  const kept = [];
  for (const item of items) {
    try {
      const page = await fetch(item.link, { headers: { "user-agent": "realufo-strangedocs-snapshot" } });
      if (!page.ok) continue;
      if (isVerifiedPage(await page.text(), item.id)) kept.push(item);
    } catch { /* unreachable doc page = not verified = not shown */ }
  }
  if (kept.length === 0) {
    console.error("no verified items — keeping existing snapshot untouched");
    process.exit(existsSync(OUT) ? 0 : 1);
  }
  const snapshot = { generatedAt: new Date().toISOString(), source: FEED, items: kept };
  writeFileSync(OUT, JSON.stringify(snapshot, null, 2) + "\n");
  console.log(`snapshot: ${kept.length}/${items.length} feed items verified+reviewed -> ${OUT}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
