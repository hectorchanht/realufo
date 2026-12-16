-- Country-archive catalog (2026-12-16 phased 301-merge follow-up): the 11
-- /archive/<country> pages (argentina, brazil, canada, chile, geipan, italy,
-- peru, spain, uk, nz, uruguay) render their record listings from D1 instead
-- of static data, and self-update weekly from official sources via
-- crawler/ingest/countries.py (.github/workflows/country-archives.yml).
-- Full-corpus sources: GEIPAN official XLSX export, UK National Archives
-- Discovery API, Chile SEFAA WordPress REST. The other eight countries are
-- catalog-link records seeded from crawler/ingest/data/country_catalog.json
-- (official URLs only, health-checked weekly).
-- country_sources carries the freshness state the pages display
-- (record_count / last_checked / last_changed) plus the content_hash the
-- crawler diffs against and last_error for loud failure.
CREATE TABLE IF NOT EXISTS country_records (
  country TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT,
  summary TEXT,
  record_date TEXT,
  classification TEXT,
  region TEXT,
  agency TEXT,
  source_url TEXT,
  provenance TEXT,
  fetched_at TEXT,
  PRIMARY KEY (country, external_id)
);
CREATE INDEX IF NOT EXISTS idx_country_records_country_date
  ON country_records(country, record_date);

CREATE TABLE IF NOT EXISTS country_sources (
  country TEXT PRIMARY KEY,
  official_url TEXT,
  cadence TEXT,
  status TEXT,
  record_count INTEGER,
  content_hash TEXT,
  last_checked TEXT,
  last_changed TEXT,
  last_error TEXT
);
