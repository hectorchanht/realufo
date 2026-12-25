import { applyD1Migrations, env } from "cloudflare:test";
import { beforeAll, describe, it, expect } from "vitest";

const EXPECTED = ["affiliate_picks","api_usage","archives","article_records","articles","ask_cache","ask_log","assets","boards","bot_job_versions","bot_jobs","bot_settings","cases","comments","country_records","country_sources","email_subscribers","event_ask_spend","event_social_log","event_state","follows","hub_highlights","mod_actions","mod_actors","mod_appeals","mod_reports","mod_verdict_cache","newsletter_issues","poll_social","poll_votes","posts","presence","push_state","push_subs","rate_events","record_fts","record_fts_config","record_fts_content","record_fts_data","record_fts_docsize","record_fts_idx","record_links","record_ocr","record_text","record_tldr","record_verdicts","records","reply_subs","short_likes","short_motion","sightings","social_auth","social_posts","stats","text_index","threads","ticker","users","votes","webhook_subs","x_posts"];

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

describe("schema", () => {
  it("x_posts dedupes on (stream, ref) and checks status", async () => {
    const ins = (ref: string, status = "draft") =>
      env.DB.prepare("INSERT INTO x_posts(stream,ref,text,ai,cost_usd,status) VALUES ('pick',?,'t',0,0.015,?)").bind(ref, status).run();
    await ins("S-1");
    await expect(ins("S-1")).rejects.toThrow(/UNIQUE/);
    await expect(ins("S-2", "bogus")).rejects.toThrow(/CHECK/);
  });

  it("social_posts dedupes on (x_post_id, platform) and checks platform/status", async () => {
    const x = await env.DB.prepare("INSERT INTO x_posts(stream,ref,text,ai,cost_usd,status) VALUES ('pick','SP-1','t',0,0.015,'posted') RETURNING id").first<{ id: number }>();
    const ins = (platform: string, status = "draft") =>
      env.DB.prepare("INSERT INTO social_posts(x_post_id,platform,status) VALUES (?,?,?)").bind(x!.id, platform, status).run();
    await ins("bsky");
    await expect(ins("bsky")).rejects.toThrow(/UNIQUE/);
    await expect(ins("myspace")).rejects.toThrow(/CHECK/);
    await expect(ins("fb", "bogus")).rejects.toThrow(/CHECK/);
  });

  it("users soft-deletes: deleted_at column exists and live reads exclude deleted rows (R3, 0056)", async () => {
    const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('users')").all<{ name: string }>();
    expect(results.map(r => r.name)).toContain("deleted_at");
    await env.DB.prepare("INSERT INTO users(id,handle) VALUES ('u-live','a'),('u-gone','b')").run();
    await env.DB.prepare("UPDATE users SET deleted_at=datetime('now') WHERE id='u-gone'").run();
    const live = await env.DB.prepare("SELECT id FROM users WHERE deleted_at IS NULL ORDER BY id").all<{ id: string }>();
    expect(live.results.map(r => r.id)).toEqual(["u-live"]);
    const kept = await env.DB.prepare("SELECT count(*) n FROM users WHERE id='u-gone'").first<{ n: number }>();
    expect(kept!.n).toBe(1); // the row is recoverable, not gone
  });

  it("has all tables", async () => {
    // `_cf_%` covers D1's own internal bookkeeping (e.g. KV metadata); `d1_migrations`
    // is applyD1Migrations()'s own tracking table (a real table it creates, not a
    // `_cf_%`-prefixed one — attempting to rename it to a `_cf_`-prefixed name via the
    // migrationsTableName param is rejected by D1 with SQLITE_AUTH, that prefix is
    // reserved), so it's excluded explicitly alongside the brief's original filters.
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name"
    ).all<{ name: string }>();
    expect(results.map(r => r.name)).toEqual(EXPECTED);
  });

  it("daily ask-cap query uses an (action, created_at) index", async () => {
    const plan = await env.DB.prepare(
      "EXPLAIN QUERY PLAN SELECT count(*) c FROM rate_events WHERE action='ask' AND actor_id NOT LIKE 'ip:%' AND created_at >= date('now')"
    ).all<{ detail: string }>();
    expect(plan.results.map((r) => r.detail).join(" ")).toContain("idx_rate_action_time");
  });
});
