import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { COUNTRY_ARCHIVES, COUNTRY_SLUGS, countryArchiveHtml } from "../lib/countryArchives";

// Country archives self-update from D1 (country_records/country_sources).
// Migration 0055 creates the tables; CREATE IF NOT EXISTS here keeps this
// spec independent of migration timing (same contract columns).
beforeAll(async () => {
  await seedTestDB(env.DB);
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS country_records (
         country TEXT NOT NULL, external_id TEXT NOT NULL, title TEXT NOT NULL,
         summary TEXT, record_date TEXT, classification TEXT, region TEXT,
         agency TEXT, source_url TEXT, provenance TEXT, fetched_at TEXT,
         PRIMARY KEY (country, external_id))`,
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS country_sources (
         country TEXT PRIMARY KEY, official_url TEXT, cadence TEXT, status TEXT,
         record_count INTEGER, content_hash TEXT, last_checked TEXT,
         last_changed TEXT, last_error TEXT)`,
    ),
  ]);
  await env.DB.prepare(
    `INSERT INTO country_sources (country, official_url, cadence, status, record_count, last_checked, last_changed)
     VALUES ('geipan', 'https://www.cnes-geipan.fr/fr/recherche/cas', 'weekly', 'ok', 3,
             '2026-12-16T08:30:00Z', '2026-12-15T08:30:00Z')`,
  ).run();
  const ins = env.DB.prepare(
    `INSERT INTO country_records (country, external_id, title, summary, record_date, classification, region, agency, source_url)
     VALUES ('geipan', ?, ?, ?, ?, ?, ?, 'GEIPAN', ?)`,
  );
  await env.DB.batch([
    ins.bind("2026-01-51731", "Latest <b>case</b> & sighting", "A luminous object & witnesses.", "2026-01-30", "PAN D", "Yvelines (78)", "https://www.cnes-geipan.fr/fr/cas/2026-01-51731"),
    ins.bind("2025-12-51729", "Older case", "Probably a satellite.", "2025-12-20", "PAN B", "Rhône (69)", "https://www.cnes-geipan.fr/fr/cas/2025-12-51729"),
    ins.bind("1977-01-00001", "Oldest case", null, "1977-01-01", "PAN C", null, "https://www.cnes-geipan.fr/fr/cas/1977-01-00001"),
  ]);
});

// Fake SPA shell: web/dist is gitignored, so on a clean checkout the real ASSETS binding serves
// an empty body and every SSR assertion below would see "".
const SHELL = '<html><head><!--META--></head><body><div id="root"></div></body></html>';
const testEnv = { ...env, ASSETS: { fetch: async () => new Response(SHELL) } } as any;
const get = (path: string) => worker.fetch(new Request(`https://realufo.org${path}`), testEnv, {} as any);

describe("country archive live catalog", () => {
  it("all 11 archives are editorial-only (no static records)", () => {
    expect(COUNTRY_SLUGS).toHaveLength(11);
    for (const slug of COUNTRY_SLUGS) expect(COUNTRY_ARCHIVES[slug]).not.toHaveProperty("records");
  });

  it("builder: pending line when live is missing/empty, count + truncation when live", () => {
    expect(countryArchiveHtml("geipan")).toContain("Catalog sync pending");
    expect(countryArchiveHtml("geipan", null)).toContain("Catalog sync pending");
    expect(countryArchiveHtml("geipan", { count: 0, lastChecked: null, lastChanged: null, status: null, records: [] }))
      .toContain("Catalog sync pending");
    const html = countryArchiveHtml("geipan", {
      count: 3404, lastChecked: "2026-12-16T08:30:00Z", lastChanged: "2026-12-15", status: "ok",
      records: [{ title: "T", summary: "x".repeat(400), date: "2026-01-30", classification: "PAN D", region: null, agency: "GEIPAN", href: "javascript:alert(1)" }],
    })!;
    expect(html).toContain("3,404 case records in the merged catalog");
    expect(html).toContain("Source last checked 2026-12-16 · catalog last changed 2026-12-15");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("x".repeat(281));
    expect(countryArchiveHtml("nope")).toBeNull();
  });

  it("SSR page shows count, latest record (escaped) and last checked", async () => {
    const res = await get("/archive/geipan");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("3 case records in the merged catalog");
    expect(html).toContain("Source last checked 2026-12-16 · catalog last changed 2026-12-15");
    expect(html).toContain("Latest &lt;b&gt;case&lt;/b&gt; &amp; sighting");
    expect(html).toContain('href="https://www.cnes-geipan.fr/fr/cas/2026-01-51731"');
    expect(html).toContain("2026-01-30 · PAN D · Yvelines (78) · GEIPAN");
    expect(html).toContain("The full catalog lives at the official source");
    expect(html).not.toContain("Catalog sync pending");
  });

  it("SSR page for an unsynced country shows the pending line, editorial intact", async () => {
    const html = await (await get("/archive/argentina")).text();
    expect(html).toContain("Catalog sync pending");
    expect(html).toContain("CEFAe");
    expect(html).toContain("Official sources");
  });

  it("API returns the live shape, latest first", async () => {
    const res = await get("/api/country/geipan");
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.slug).toBe("geipan");
    expect(body.count).toBe(3);
    expect(body.lastChecked).toBe("2026-12-16T08:30:00Z");
    expect(body.lastChanged).toBe("2026-12-15T08:30:00Z");
    expect(body.status).toBe("ok");
    expect(body.records.map((r: any) => r.id)).toEqual(["2026-01-51731", "2025-12-51729", "1977-01-00001"]);
    expect(body.records[0]).toMatchObject({
      title: "Latest <b>case</b> & sighting", date: "2026-01-30", classification: "PAN D",
      region: "Yvelines (78)", agency: "GEIPAN", href: "https://www.cnes-geipan.fr/fr/cas/2026-01-51731",
    });
  });

  it("API: known-but-unsynced slug is an empty catalog, unknown slug 404s", async () => {
    const empty = await (await get("/api/country/argentina")).json() as any;
    expect(empty).toMatchObject({ slug: "argentina", count: 0, lastChecked: null, records: [] });
    expect((await get("/api/country/atlantis")).status).toBe(404);
  });

  it("sitemap lastmod follows country_sources.last_changed, omitted while unsynced", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toContain("<loc>https://realufo.org/archive/geipan</loc><lastmod>2026-12-15</lastmod>");
    expect(xml).toContain("<loc>https://realufo.org/archive/argentina</loc></url>"); // no sync yet = no date claimed
  });
});
