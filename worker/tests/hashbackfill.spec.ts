import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { createHash } from "node:crypto";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { hashBatch } from "../routes/hashbackfill";

beforeAll(async () => {
  await seedTestDB(env.DB);
  // The seed ships asset rows with no R2 object behind them; this spec owns the (per-file isolated) assets table.
  await env.DB.prepare("DELETE FROM assets").run();
  // assets.record_id is a foreign key to records(id): the fixture assets need parent rows.
  await env.DB.prepare("INSERT INTO records(id,archive,kind,title,status) VALUES ('TEST-HASH-1','wargov','pdf','Hash 1','live'), ('TEST-HASH-2','wargov','pdf','Hash 2','live')").run();
});

const TOKEN = "test-admin-token";
function authed(path: string) {
  return new Request(`https://x${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}` },
  });
}

describe("POST /__hash-assets", () => {
  it("rejects without the admin token", async () => {
    const res = await worker.fetch(new Request("https://x/__hash-assets", { method: "POST" }), env as any, {} as any);
    expect(res.status).toBe(404);
  });
  it("hashes R2 objects and stores SHA-256 in D1", async () => {
    (env as any).ADMIN_TOKEN = TOKEN;
    const body = new TextEncoder().encode("hello realufo 2026");
    const want = createHash("sha256").update(body).digest("hex");
    await env.MEDIA.put("test/hashme.bin", body);
    await env.DB.prepare(
      "INSERT INTO assets (record_id, role, r2_key, cdn_url, mime, bytes) VALUES (?,?,?,?,?,?)"
    ).bind("TEST-HASH-1", "full", "test/hashme.bin", "https://assets.realufo.org/test/hashme.bin", "application/octet-stream", body.length).run();

    const res = await worker.fetch(authed("/__hash-assets?limit=5"), env as any, {} as any);
    expect(res.status).toBe(200);
    const d: any = await res.json();
    expect(d.hashed.length).toBeGreaterThan(0);
    const row = await env.DB.prepare("SELECT sha256 FROM assets WHERE r2_key=?").bind("test/hashme.bin").first<{ sha256: string }>();
    expect(row?.sha256).toBe(want);
    expect(d.remaining).toBe(0);

    // second call: nothing left to hash
    const res2 = await worker.fetch(authed("/__hash-assets?limit=5"), env as any, {} as any);
    const d2: any = await res2.json();
    expect(d2.hashed).toEqual([]);
    await env.MEDIA.delete("test/hashme.bin");
  });
  it("skips assets whose R2 object is missing", async () => {
    (env as any).ADMIN_TOKEN = TOKEN;
    await env.DB.prepare(
      "INSERT INTO assets (record_id, role, r2_key, cdn_url, mime) VALUES (?,?,?,?,?)"
    ).bind("TEST-HASH-2", "full", "test/does-not-exist.bin", "https://assets.realufo.org/test/does-not-exist.bin", "application/octet-stream").run();
    const res = await worker.fetch(authed("/__hash-assets?limit=5"), env as any, {} as any);
    const d: any = await res.json();
    expect(d.skipped.some((s: any) => s.reason === "r2 object missing")).toBe(true);
  });
  it("rows it cannot hash never block the ones behind them (no re-select spin until the budget runs out)", async () => {
    await env.DB.prepare("DELETE FROM assets").run();
    for (let i = 0; i < 3; i++)
      await env.DB.prepare("INSERT INTO assets (record_id, role, r2_key, cdn_url, mime, bytes) VALUES ('TEST-HASH-2','full',?,?, 'application/octet-stream', ?)")
        .bind(`test/gone-${i}.bin`, `https://assets.realufo.org/test/gone-${i}.bin`, i + 1).run();
    const body = new TextEncoder().encode("behind the missing ones");
    await env.MEDIA.put("test/behind.bin", body);
    await env.DB.prepare("INSERT INTO assets (record_id, role, r2_key, cdn_url, mime, bytes) VALUES ('TEST-HASH-1','full','test/behind.bin','https://assets.realufo.org/test/behind.bin','application/octet-stream',?)")
      .bind(body.length).run();
    const t0 = Date.now();
    const d = await hashBatch(env as any, 5000, 2); // batch of 2: the first full batch is all missing objects
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(d.hashed).toHaveLength(1);
    expect(d.skipped).toHaveLength(3);
    expect(d.remaining).toBe(3);
    await env.MEDIA.delete("test/behind.bin");
  });
});
