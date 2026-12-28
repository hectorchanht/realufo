// The visitor picks the AI provider (conv-685): the picked one is the one called,
// its answers have their own cache entries, and the visitor's key stays in the request.
// Its models come live from the provider and its errors arrive in its own words (conv-697).
import { env } from "cloudflare:test";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../index";
import { ASK_LLM_MODEL } from "../lib/ask";
import { ASK_PROVIDERS, DEFAULT_PICK } from "../lib/askModels";
import { setEventMode } from "../lib/eventMode";
import { seedTestDB } from "./helpers";

const KEY = "sk-visitor-0123456789abcdef";
const FREE = "@cf/openai/gpt-oss-120b";
const MODEL = "vendor/chat-1";
const KEYED = ASK_PROVIDERS.filter((p) => p.keyUrl);

// Fake provider answers: Cloudflare's catalog, and the OpenAI-shaped list of the others.
const cfModel = (name: string, output = 1, more: object[] = []) => ({
  name,
  task: { name: "Text Generation" },
  properties: [{ property_id: "price", value: [{ unit: "per M input tokens", price: 0.5 }, { unit: "per M output tokens", price: output }] }, ...more],
});
const reasoning = { property_id: "reasoning", value: "true" };
let catalog: () => Response;
let list: () => Response;
const lists = (...ids: string[]) => () => Response.json({ data: ids.map((id) => ({ id })) });

beforeAll(async () => {
  await seedTestDB(env.DB);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO records(id,archive,agency,title,kind,status) VALUES('PICK-1','aaro','AARO','Mystery memo','pdf','live')"),
    env.DB.prepare("INSERT INTO record_text(record_id,pages,total_pages,ai_summary) VALUES('PICK-1','[]',1,'A radar contact vanished.')"),
  ]);
});

let usage: Record<string, number> = {};
let aiCalls: { model: string; input: any }[] = [];
let aiError: Error | null = null;
let content: unknown = "Site model says radar [1].";
const AI = {
  run: async (model: string, input: any) => {
    aiCalls.push({ model, input });
    if (model.includes("bge-m3")) return { data: [Array(1024).fill(0.01)] };
    if (model.includes("reranker")) return { response: input.contexts.map((_: unknown, id: number) => ({ id, score: 1 - id / 10 })) };
    if (aiError) throw aiError;
    return { choices: [{ message: { content, reasoning_content: "private notes" } }], usage };
  },
};
const VECTORIZE = {
  query: async () => ({ count: 1, matches: [{ id: "a", score: 0.8, metadata: { record_id: "CIA-UAP-017", page: 2, text: "radar text" } }] }),
};
const llmModels = () => aiCalls.map((c) => c.model).filter((m) => !m.includes("bge-"));

let listCalls: { url: string; headers: Headers; cf?: any }[] = [];
let outside: { url: string; auth: string | null; body: any }[] = [];
let reply: () => Response;
let logged: string[] = [];

const send = (path: string, init?: RequestInit, extra: Record<string, unknown> = {}) =>
  worker.fetch(
    new Request("https://x" + path, { ...init, headers: { "X-Anon-Id": "picker" } }),
    { ...env, FEATURE_ASK: "on", AI, VECTORIZE, ...extra } as any,
    {} as any,
  );
const post = (path: string, body: unknown, extra?: Record<string, unknown>) => send(path, { method: "POST", body: JSON.stringify(body) }, extra);
const askWith = (q: string, ai?: unknown) => post("/api/ask", { q, ai });
const models = (provider: string, apiKey?: string) => post("/api/ask/models", { provider, apiKey });
const json = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  aiCalls = [];
  aiError = null;
  usage = { neurons: 1000 };
  outside = [];
  logged = [];
  content = "Site model says radar [1].";
  reply = () => Response.json({ choices: [{ message: { content: "Visitor model says radar [1]." } }] });
  listCalls = [];
  catalog = () => Response.json({ models: [cfModel(ASK_LLM_MODEL), cfModel(FREE, 1, [reasoning]), cfModel("@cf/v/plain")] });
  list = lists(MODEL, "vendor/chat-2");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!init.body) {
      listCalls.push({ url, headers: new Headers(init.headers), cf: (init as any).cf });
      return url.includes("cloudflare") ? catalog() : list();
    }
    outside.push({ url, auth: new Headers(init.headers).get("authorization"), body: JSON.parse(String(init.body)) });
    return reply();
  });
  for (const m of ["log", "error", "warn"] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a.join(" ")));
  await env.DB.batch(["ask_cache", "ask_log", "rate_events", "event_ask_spend"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  await setEventMode(env as any, { level: "off" });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/ask with a picked provider", () => {
  it("no pick runs today's default model", async () => {
    expect(DEFAULT_PICK).toEqual({ provider: "workers-ai", model: ASK_LLM_MODEL });
    const b = await json(await askWith("what did radar see?"));
    expect(llmModels()).toEqual([ASK_LLM_MODEL]);
    expect(b.model).toEqual(DEFAULT_PICK);
    expect(outside).toEqual([]);
  });

  it("another free model is the one called, without the Qwen-only switches", async () => {
    const b = await json(await askWith("what did radar see?", { provider: "workers-ai", model: FREE }));
    expect(llmModels()).toEqual([FREE]);
    const { input } = aiCalls.at(-1)!;
    expect(input.messages[1].content).not.toContain("/no_think");
    expect(input.chat_template_kwargs).toBeUndefined();
    expect(b.model).toEqual({ provider: "workers-ai", model: FREE });
  });

  it.each(KEYED)("$id is called with the visitor's key, and our model is not", async (p) => {
    const r = await askWith("what did radar see?", { provider: p.id, model: MODEL, apiKey: KEY });
    expect((await json(r)).answer).toBe("Visitor model says radar [1].");
    expect(outside).toHaveLength(1);
    expect(outside[0].url).toMatch(/^https:\/\/[^?]+\/chat\/completions$/);
    expect(outside[0].auth).toBe(`Bearer ${KEY}`);
    expect(outside[0].body.model).toBe(MODEL);
    expect(llmModels()).toEqual([]);
  });

  it("each provider goes to its own host", async () => {
    for (const p of KEYED) await askWith("host question", { provider: p.id, model: MODEL, apiKey: KEY });
    expect(new Set(outside.map((o) => new URL(o.url).host)).size).toBe(ASK_PROVIDERS.length - 1);
  });

  it("answers from different models never share a cache entry", async () => {
    const q = "what did radar see?";
    await askWith(q);
    const own = await json(await askWith(q, { provider: "openai", model: MODEL, apiKey: KEY }));
    expect(own).toMatchObject({ cached: false, answer: "Visitor model says radar [1]." });
    expect(await json(await askWith(q, { provider: "workers-ai", model: FREE }))).toMatchObject({ cached: false });
    expect(await json(await askWith(q))).toMatchObject({ cached: true, answer: "Site model says radar [1]." });
    expect(await json(await askWith(q, { provider: "openai", model: MODEL, apiKey: KEY }))).toMatchObject({ cached: true, answer: "Visitor model says radar [1]." });
    // A question worded like another model's key still gets its own entry.
    expect(await json(await askWith(`openai/${MODEL}|0.45|p6|${q}`))).toMatchObject({ cached: false });
  });

  it("the default keeps the cache key it had, so GET and POST share answers", async () => {
    await send("/api/ask?q=" + encodeURIComponent("Shared Question"));
    expect((await env.DB.prepare("SELECT key FROM ask_cache").first<{ key: string }>())!.key).toBe("0.45|p6|shared question");
    expect(await json(await askWith("shared question"))).toMatchObject({ cached: true });
  });

  it("the visitor's key is in no table, log line or response, on success or failure", async () => {
    const texts: string[] = [];
    for (const status of [200, 401, 500]) {
      if (status !== 200) reply = () => Response.json({ error: { message: `Incorrect API key provided: ${KEY}` } }, { status });
      texts.push(await (await askWith(`leak check ${status}`, { provider: "openai", model: MODEL, apiKey: KEY })).text());
      texts.push(await (await post("/api/records/PICK-1/starter", { ai: { provider: "groq", model: MODEL, apiKey: KEY } })).text());
    }
    const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND sql NOT LIKE '%VIRTUAL%' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").all<{ name: string }>();
    for (const { name } of tables.results) texts.push(JSON.stringify((await env.DB.prepare(`SELECT * FROM "${name}"`).all()).results));
    expect(tables.results.map((t) => t.name)).toEqual(expect.arrayContaining(["ask_cache", "ask_log"]));
    expect([...texts, ...logged].filter((t) => t.includes(KEY))).toEqual([]);
  });

  it("passes on the provider's own words, without the key", async () => {
    const masked = "sk-visit****************cdef";
    const cases: [Response, string][] = [
      [Response.json({ error: { message: `Incorrect API key provided: ${KEY}. Find yours in the dashboard.` } }, { status: 401 }), "OpenAI: Incorrect API key provided: [key]. Find yours in the dashboard. (HTTP 401)"],
      [Response.json({ error: { message: `Incorrect API key provided: ${masked}.` } }, { status: 401 }), "OpenAI: Incorrect API key provided: [key]. (HTTP 401)"],
      [Response.json({ error: { message: "You exceeded your current quota" } }, { status: 429 }), "OpenAI: You exceeded your current quota (HTTP 429)"],
      [new Response("<html>bad gateway</html>", { status: 502 }), "OpenAI: HTTP 502"],
    ];
    for (const [res, words] of cases) {
      reply = () => res;
      const r = await askWith("broken provider", { provider: "openai", model: MODEL, apiKey: KEY });
      expect(r.status).toBe(502);
      expect((await json(r)).error).toBe(words);
    }
    expect(await env.DB.prepare("SELECT count(*) c FROM ask_cache").first()).toEqual({ c: 0 });
  });

  it("our own binding's error arrives in its own words too", async () => {
    aiError = new Error("5018: This account is not allowed to access this model.");
    const r = await askWith("no access", { provider: "workers-ai", model: FREE });
    expect(r.status).toBe(502);
    expect((await json(r)).error).toBe("Cloudflare Workers AI: 5018: This account is not allowed to access this model.");
  });

  it("refuses an unknown provider, an unlisted model and a missing key before any AI call", async () => {
    for (const ai of [{ provider: "evil" }, { provider: "openai", model: "gpt-99", apiKey: KEY }, { provider: "workers-ai", model: "gpt-6-luna" }, { provider: "workers-ai", model: "@cf/baai/bge-m3" }, { provider: "openai", apiKey: KEY }, { provider: "openai", model: "a|b", apiKey: KEY }, { provider: "openai", model: MODEL }, { provider: "openai", model: MODEL, apiKey: "a b\r\nx: y" }, "openai"])
      expect((await askWith("refused", ai)).status).toBe(400);
    expect(aiCalls).toEqual([]);
    expect(outside).toEqual([]);
  });

  it("a model the provider adds can be used at once, and one it removes cannot", async () => {
    const pick = { provider: "workers-ai", model: "@cf/new/tomorrow" };
    const before = await askWith("new model", pick);
    expect(before.status).toBe(400);
    expect((await json(before)).error).toBe("Cloudflare Workers AI does not list @cf/new/tomorrow now — choose another model");
    catalog = () => Response.json({ models: [cfModel("@cf/new/tomorrow")] });
    expect((await askWith("new model", pick)).status).toBe(200);
    expect(llmModels()).toEqual(["@cf/new/tomorrow"]);
    expect((await askWith("gone model", { provider: "workers-ai", model: FREE })).status).toBe(400);
  });

  it("a thinking model gets room to think, a plain one does not", async () => {
    await askWith("room one", { provider: "workers-ai", model: FREE });
    expect(aiCalls.at(-1)!.input).toMatchObject({ max_completion_tokens: 2400, reasoning_effort: "low" });
    await askWith("room two", { provider: "workers-ai", model: "@cf/v/plain" });
    expect(aiCalls.at(-1)!.input.max_tokens).toBe(400);
    expect(aiCalls.at(-1)!.input.reasoning_effort).toBeUndefined();
  });

  it("a model that only reasoned is an error: no private notes, no false 'not covered', still counted", async () => {
    await setEventMode(env as any, { level: "L2" });
    content = null;
    const r = await askWith("reasoning only", { provider: "workers-ai", model: FREE });
    expect(r.status).toBe(502);
    expect((await json(r)).error).toMatch(/empty answer/);
    expect(await env.DB.prepare("SELECT model FROM event_ask_spend").first()).toEqual({ model: FREE });
  });

  it("the event budget counts our models and not a call on the visitor's key", async () => {
    await setEventMode(env as any, { level: "L2" });
    const models = async () => (await env.DB.prepare("SELECT model FROM event_ask_spend").all<{ model: string }>()).results.map((r) => r.model);
    await askWith("budget default");
    expect(await models()).toEqual([ASK_LLM_MODEL]);
    await askWith("budget own key", { provider: "openai", model: MODEL, apiKey: KEY });
    expect(await models()).toEqual([ASK_LLM_MODEL]);
    await env.DB.prepare("UPDATE event_state SET spend_usd=150 WHERE id=1").run();
    expect((await askWith("over budget")).status).toBe(503);
  });
});

describe("the budget and newly listed models", () => {
  const spent = async () => (await env.DB.prepare("SELECT model, usd FROM event_ask_spend").all<{ model: string; usd: number }>()).results.filter((r) => !r.model.includes("bge-"));

  it("no reported cost = the highest price in the catalog, not free", async () => {
    await setEventMode(env as any, { level: "L2" });
    catalog = () => Response.json({ models: [cfModel("@cf/v/plain", 0.01), cfModel("@cf/v/dear", 40)] });
    usage = { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 };
    await askWith("cost one", { provider: "workers-ai", model: "@cf/v/plain" });
    expect((await spent())[0].usd).toBeCloseTo(1.4 + 40, 5); // input: the floor beats this catalog
    usage = {};
    await askWith("cost two", { provider: "workers-ai", model: "@cf/v/plain" });
    expect((await spent())[1].usd).toBeGreaterThan((400 * 40) / 1e6); // the whole cap, plus the prompt
  });

  it("a catalog without prices still does not make calls free", async () => {
    await setEventMode(env as any, { level: "L2" });
    catalog = () => Response.json({ models: [{ name: "@cf/v/plain", task: { name: "Text Generation" } }] });
    usage = { prompt_tokens: 1000, completion_tokens: 1_000_000 };
    await askWith("no prices", { provider: "workers-ai", model: "@cf/v/plain" });
    expect((await spent())[0].usd).toBeGreaterThan(4.8);
  });

  it("a picked starter rewrite is counted, and stops with the budget and the daily cap", async () => {
    const url = "/api/records/PICK-1/starter";
    const ai = { provider: "workers-ai", model: "@cf/v/plain" };
    content = "Is this counted?";
    await setEventMode(env as any, { level: "L2" });
    expect((await post(url, { ai })).status).toBe(200);
    expect(await spent()).toHaveLength(1);
    await env.DB.prepare("DELETE FROM ask_cache").run();
    await env.DB.prepare("UPDATE event_state SET spend_usd=150 WHERE id=1").run();
    expect((await post(url, { ai })).status).toBe(503);
    await setEventMode(env as any, { level: "off" });
    expect((await post(url, { ai }, { ASK_DAILY_MAX: "1" })).status).toBe(503);
    expect(llmModels()).toHaveLength(1);
  });
});

describe("POST /api/ask/models", () => {
  it("is what the provider answers today: an added model appears, a removed one is gone", async () => {
    const ids = async (p: string, key?: string) => (await json(await models(p, key))).models.map((m: any) => m.id);
    expect(await ids("groq", KEY)).toEqual([MODEL, "vendor/chat-2"]);
    list = lists("vendor/chat-2", "vendor/chat-3");
    expect(await ids("groq", KEY)).toEqual(["vendor/chat-2", "vendor/chat-3"]);
    expect(await ids("workers-ai")).toEqual([ASK_LLM_MODEL, FREE, "@cf/v/plain"]);
    catalog = () => Response.json({ models: [cfModel("@cf/new/tomorrow")] });
    expect(await ids("workers-ai")).toEqual(["@cf/new/tomorrow"]);
  });

  it("the key goes to that provider in a header; only our keyless list is kept at the edge", async () => {
    await models("openai", KEY);
    await models("workers-ai", KEY);
    expect(listCalls.map((c) => new URL(c.url).host)).toEqual(["api.openai.com", expect.stringContaining("cloudflare")]);
    expect(listCalls[0].headers.get("authorization")).toBe(`Bearer ${KEY}`);
    expect(listCalls[0].cf).toBeUndefined();
    expect(JSON.stringify([...listCalls[1].headers])).not.toContain(KEY);
    expect(listCalls[1].cf.cacheTtlByStatus["200-299"]).toBeGreaterThan(0);
  });

  it("a failed fetch gives the provider's own words, never the key and never a built-in list", async () => {
    list = () => Response.json({ error: { message: `Invalid API Key ${KEY}` } }, { status: 401 });
    const r = await models("groq", KEY);
    expect(r.status).toBe(502);
    expect(await json(r)).toEqual({ error: "Groq: Invalid API Key [key] (HTTP 401)" });
    catalog = () => new Response("catalog down", { status: 503 });
    expect(await json(await models("workers-ai"))).toEqual({ error: "Cloudflare Workers AI: catalog down (HTTP 503)" });
    expect(logged.filter((l) => l.includes(KEY))).toEqual([]);
  });

  it("asks nobody without a known provider and a usable key, and has a limit", async () => {
    for (const [p, k] of [["evil", KEY], ["groq", undefined], ["groq", "short"]] as const) expect((await models(p, k)).status).toBe(400);
    expect(listCalls).toEqual([]);
    expect((await post("/api/ask/models", { provider: "groq", apiKey: KEY }, { RATE_MAX: "1" })).status).toBe(200);
    expect((await post("/api/ask/models", { provider: "groq", apiKey: KEY }, { RATE_MAX: "1" })).status).toBe(429);
  });
});

describe("POST /api/records/:id/starter (rewrite with a picked model)", () => {
  const url = "/api/records/PICK-1/starter";

  it("the picked provider writes it, and the shared starter is untouched", async () => {
    content = "Is the shared question fair?";
    reply = () => Response.json({ choices: [{ message: { content: "Did the visitor's model ask this?" } }] });
    expect((await json(await send(url))).question).toBe("Is the shared question fair?");
    const own = await json(await post(url, { ai: { provider: "groq", model: MODEL, apiKey: KEY } }));
    expect(own.question).toBe("Did the visitor's model ask this?");
    expect(outside[0].url).toContain("api.groq.com");
    expect(await json(await send(url))).toEqual({ question: "Is the shared question fair?", cached: true });
  });

  it("an unusable rewrite is an error and is not cached", async () => {
    content = "Not a question.";
    expect((await post(url, { ai: { provider: "workers-ai", model: FREE } })).status).toBe(502);
    expect(await env.DB.prepare("SELECT count(*) c FROM ask_cache").first()).toEqual({ c: 0 });
  });
});
