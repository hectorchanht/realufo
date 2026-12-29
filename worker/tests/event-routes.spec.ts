// Event mode as visitors and the operator meet it: homepage swap, banner, cache
// profile, kill switch, and the /__event/social gate. (Budget and state: event-mode.spec.ts.)
import { env, createExecutionContext } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { setEventMode } from "../lib/eventMode";

const SHELL = `<!doctype html><html><head><!--META--></head><body class="app"><div id="root"></div></body></html>`;
const ASSETS = {
  fetch: async (r: Request) =>
    new URL(typeof r === "string" ? r : r.url).pathname.endsWith(".json")
      ? new Response("{}", { headers: { "content-type": "application/json" } })
      : new Response(SHELL, { headers: { "content-type": "text/html; charset=utf-8" } }),
};
const E = { ...env, ASSETS, ADMIN_TOKEN: "sekret" } as any;
const page = async (path: string) => {
  const res = await worker.fetch(new Request("https://realufo.org" + path), E, createExecutionContext());
  return { res, html: await res.text() };
};
const post = (path: string, body: unknown, token = "sekret") =>
  worker.fetch(new Request("https://realufo.org" + path, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
  }), E, createExecutionContext());

beforeAll(() => seedTestDB(env.DB));
beforeEach(async () => {
  await setEventMode(E, { level: "off" });
  await env.DB.prepare("DELETE FROM event_social_log").run();
});

describe("event mode pages", () => {
  it("L3 swaps the homepage for the light one; off brings the normal one back", async () => {
    await setEventMode(E, { level: "L3", by: "hector", banner: "Verified updates only" });
    const on = await page("/");
    expect(on.html).toContain("serving the lightweight archive");
    expect(on.html).toContain("Verified updates only");
    expect(on.html).not.toContain('id="root"');
    expect(on.res.headers.get("cache-control")).toContain("s-maxage=900");
    expect((await post("/__event", { level: "off" })).status).toBe(200);
    const off = await page("/");
    expect(off.html).toContain('id="root"');
    expect(off.html).not.toContain("Verified updates only");
  });
  it("L2 keeps the app and puts the banner first in the body, escaped", async () => {
    await setEventMode(E, { level: "L2", by: "hector", banner: "<script>x</script> news" });
    const { res, html } = await page("/archive");
    expect(res.status).toBe(200);
    expect(html).toContain('id="root"');
    expect(html).toMatch(/<body[^>]*><div role="alert"/);
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt; news");
    expect(html).not.toContain("<script>x</script>");
    expect(res.headers.get("cache-control")).toContain("s-maxage=900");
  });
  it("a missing page stays a 404 and does not get the long cache", async () => {
    await setEventMode(E, { level: "L2", by: "hector", banner: "b" });
    const { res } = await page("/doc/NO-SUCH-RECORD");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control") ?? "").not.toContain("s-maxage=900");
  });
});

describe("operator routes", () => {
  it("/__event refuses unknown levels and activators", async () => {
    expect((await post("/__event", { level: "L9" })).status).toBe(400);
    expect((await post("/__event", { level: "L2", by: "someone" })).status).toBe(400);
  });
  it("/__event/social: hidden without the token, held out of scope, approved in scope, each one logged", async () => {
    const draft = { platform: "x", category: "official-fact", text: "The release is out.", sourceUrl: "https://www.war.gov/ufo" };
    expect((await post("/__event/social", draft, "wrong")).status).toBe(404);
    expect((await post("/__event/social", draft)).status).toBe(403); // event off
    await setEventMode(E, { level: "L2", by: "hector" });
    expect((await post("/__event/social", { ...draft, category: "opinion" })).status).toBe(403);
    const ok = await post("/__event/social", draft);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).ok).toBe(true);
    const { results } = await env.DB.prepare("SELECT status FROM event_social_log ORDER BY id").all<{ status: string }>();
    expect(results.map((r) => r.status)).toEqual(["held", "held", "approved"]);
  });
});
