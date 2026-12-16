// GET /api/country/:slug — live merged-catalog state for one country
// archive (/archive/<slug>): country_sources sync state + the latest 20
// country_records. The tables are fed by the country crawler; until the
// first sync (or pre-migration) a known slug answers an empty catalog,
// never stale static records. Unknown slug → 404.
import type { Env } from "../env";
import { error, json } from "../lib/json";
import { COUNTRY_ARCHIVES, type CountryLive } from "../lib/countryArchives";

export interface CountryApiRecord {
  id: string;
  title: string;
  summary: string | null;
  date: string | null;
  classification: string | null;
  region: string | null;
  agency: string | null;
  href: string | null;
}

export interface CountryApiResponse extends Omit<CountryLive, "records"> {
  slug: string;
  records: CountryApiRecord[];
}

type SourceRow = { status: string | null; last_checked: string | null; last_changed: string | null };
type RecordRow = {
  external_id: string; title: string | null; summary: string | null; record_date: string | null;
  classification: string | null; region: string | null; agency: string | null; source_url: string | null;
};

/** Live catalog for one slug, or null when D1 can't answer (tables not
 *  migrated yet, transient error) — callers render the pending state. */
export async function loadCountryLive(env: Env, slug: string): Promise<CountryApiResponse | null> {
  try {
    const [source, count, records] = await Promise.all([
      env.DB.prepare("SELECT status, last_checked, last_changed FROM country_sources WHERE country = ?")
        .bind(slug).first<SourceRow>(),
      env.DB.prepare("SELECT count(*) c FROM country_records WHERE country = ?")
        .bind(slug).first<{ c: number }>(),
      env.DB.prepare(
        `SELECT external_id, title, summary, record_date, classification, region, agency, source_url
         FROM country_records WHERE country = ?
         ORDER BY record_date DESC, external_id DESC LIMIT 20`,
      ).bind(slug).all<RecordRow>(),
    ]);
    return {
      slug,
      count: count?.c ?? 0,
      lastChecked: source?.last_checked ?? null,
      lastChanged: source?.last_changed ?? null,
      status: source?.status ?? null,
      records: (records.results ?? []).map((r) => ({
        id: r.external_id,
        title: r.title || r.external_id,
        summary: r.summary,
        date: r.record_date,
        classification: r.classification,
        region: r.region,
        agency: r.agency,
        href: r.source_url,
      })),
    };
  } catch (e) {
    console.error("country live load failed", slug, e instanceof Error ? e.message : e);
    return null;
  }
}

export async function getCountry(_req: Request, env: Env, params: Record<string, string>) {
  const slug = params.slug;
  if (!COUNTRY_ARCHIVES[slug]) return error(404, "unknown country archive");
  const live = await loadCountryLive(env, slug);
  return json(live ?? { slug, count: 0, lastChecked: null, lastChanged: null, status: null, records: [] });
}
