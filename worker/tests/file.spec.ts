// worker/tests/file.spec.ts — GET /api/file/:id, the same-origin PDF/video route.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";

const BYTES = new Uint8Array(1000).map((_, i) => i % 251);
const call = (p: string, init: RequestInit = {}, extra: Record<string, unknown> = {}) =>
  worker.fetch(new Request("https://realufo.org" + p, init), { ...env, FILE_CDN_FALLBACK: undefined, ...extra } as any, {} as any);
const addFile = async (id: string, url: string, mime: string | null, role = "full") => {
  await env.DB.prepare("INSERT OR IGNORE INTO records(id,title,kind,status) VALUES(?,?,'pdf','live')").bind(id, id).run();
  await env.DB.prepare("INSERT INTO assets(record_id,role,cdn_url,mime) VALUES(?,?,?,?)").bind(id, role, url, mime).run();
};

beforeAll(async () => {
  await seedTestDB(env.DB);
  await addFile("FT-1", "https://assets.realufo.org/pdfs/test/a%20file.pdf", "application/pdf");
  await env.MEDIA.put("pdfs/test/a file.pdf", BYTES, { httpMetadata: { contentType: "application/octet-stream" } });
  await addFile("FT-MISSING", "https://assets.realufo.org/pdfs/test/gone.pdf", "application/pdf");
  await addFile("FT-BAD", "not a url", "application/pdf");
  await addFile("FT-THUMB", "https://assets.realufo.org/thumbs/x.webp", "image/webp", "thumb");
});

describe("GET /api/file/:id", () => {
  it("serves the whole file inline, with the record's mime over R2's", async () => {
    const res = await call("/api/file/FT-1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("inline"); // else mobile downloads it
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES);
  });

  it.each([
    ["bytes=0-1", 0, 1], // iOS probe
    ["bytes=200-299", 200, 299],
    ["bytes=900-", 900, 999],
    ["bytes=990-5000", 990, 999], // end past EOF is clamped
  ])("%s → 206 with the exact slice", async (range, from, to) => {
    const res = await call("/api/file/FT-1", { headers: { range } });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes ${from}-${to}/1000`);
    expect(res.headers.get("content-length")).toBe(String(to - from + 1));
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES.slice(from, to + 1));
  });

  it("bytes=-100 (suffix) → 206 with the last 100 bytes", async () => {
    const res = await call("/api/file/FT-1", { headers: { range: "bytes=-100" } });
    expect(res.status).toBe(206);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES.slice(900));
    expect(res.headers.get("content-range")).toBe("bytes 900-999/1000");
    expect(res.headers.get("content-length")).toBe("100");
  });

  it("HEAD has the headers and no body", async () => {
    const res = await call("/api/file/FT-1", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("404 for an unknown record, a thumb-only record and a missing R2 object; 400 for a bad URL", async () => {
    expect((await call("/api/file/NOPE")).status).toBe(404);
    expect((await call("/api/file/FT-THUMB")).status).toBe(404);
    expect((await call("/api/file/FT-MISSING")).status).toBe(404);
    expect((await call("/api/file/FT-BAD")).status).toBe(400);
  });

  it("an R2 miss redirects to the CDN only when the dev fallback is on", async () => {
    const res = await call("/api/file/FT-MISSING", {}, { FILE_CDN_FALLBACK: "1" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://assets.realufo.org/pdfs/test/gone.pdf");
  });
});
