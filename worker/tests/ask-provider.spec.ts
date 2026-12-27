// The visitor picks the AI provider (conv-685): the picked one is the one called,
// its answers have their own cache entries, and the visitor's key stays in the request.
import { env } from "cloudflare:test";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../index";
import { ASK_LLM_MODEL } from "../lib/ask";
import { ASK_PROVIDERS, DEFAULT_PICK } from "../lib/askModels";
import { setEventMode } from "../lib/eventMode";
import { seedTestDB } from "./helpers";

const KEY = "sk-visitor-0123456789abcdef";
const FREE = "@cf/openai/gpt-oss-120b";

beforeAll(async () => {
  await seedTestDB(env.DB);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO records(id,archive,agency,title,kind,status) VALUES('PICK-1','aaro','AARO','Mystery memo','pdf','live')"),
    env.DB.prepare("INSERT INTO record_text(record_id,pages,total_pages,ai_summary) VALUES('PICK-1','[]',1,'A radar contact vanished.')"),
  ]);
});

let aiCalls: { model: string; input: any }[] = [];
let content: unknown = "Site model says radar [1].";
const AI = {
  run: async (model: string, input: any) => {
    aiCalls.push({ model, input });
    if (model.includes("bge-m3")) return { data: [Array(1024).fill(0.01)] };
    if (model.includes("reranker")) return { response: input.contexts.map((_: unknown, id: number) => ({ id, score: 1 - id / 10 })) };
    return { choices: [{ message: { content, reasoning_content: "private notes" } }], usage: { neurons: 1000 } };
  },
};
const VECTORIZE = {
  query: async () => ({ count: 1, matches: [{ id: "a", score: 0.8, metadata: { record_id: "CIA-UAP-017", page: 2, text: "radar text" } }] }),
};
const llmModels = () => aiCalls.map((c) => c.model).filter((m) => !m.includes("bge-"));

let outside: { url: string; auth: string | null; body: any }[] = [];
let reply: () => Response;
let logged: string[] = [];

const send = (path: string, init?: RequestInit) =>
  worker.fetch(
    new Request("https://x" + path, { ...init, headers: { "X-Anon-Id": "picker" } }),
    { ...env, FEATURE_ASK: "on", AI, VECTORIZE } as any,
    {} as any,
  );
const post = (path: string, body: unknown) => send(path, { method: "POST", body: JSON.stringify(body) });
const askWith = (q: string, ai?: unknown) => post("/api/ask", { q, ai });
const json = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  aiCalls = [];
  outside = [];
  logged = [];
  content = "Site model says radar [1].";
  reply = () => Response.json({ choices: [{ message: { content: "Visitor model says radar [1]." } }] });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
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

  it.each(ASK_PROVIDERS.filter((p) => p.keyUrl))("$id is called with the visitor's key, and our model is not", async (p) => {
    const model = p.models[1].id;
    const r = await askWith("what did radar see?", { provider: p.id, model, apiKey: KEY });
    expect((await json(r)).answer).toBe("Visitor model says radar [1].");
    expect(outside).toHaveLength(1);
    expect(outside[0].url).toMatch(/^https:\/\/[^?]+\/chat\/completions$/);
    expect(outside[0].auth).toBe(`Bearer ${KEY}`);
    expect(outside[0].body.model).toBe(model);
    expect(llmModels()).toEqual([]);
  });

  it("each provider goes to its own host", async () => {
    for (const p of ASK_PROVIDERS.filter((x) => x.keyUrl)) await askWith("host question", { provider: p.id, apiKey: KEY });
    expect(new Set(outside.map((o) => new URL(o.url).host)).size).toBe(ASK_PROVIDERS.length - 1);
  });

  it("answers from different models never share a cache entry", async () => {
    const q = "what did radar see?";
    await askWith(q);
    const own = await json(await askWith(q, { provider: "openai", apiKey: KEY }));
    expect(own).toMatchObject({ cached: false, answer: "Visitor model says radar [1]." });
    expect(await json(await askWith(q, { provider: "workers-ai", model: FREE }))).toMatchObject({ cached: false });
    expect(await json(await askWith(q))).toMatchObject({ cached: true, answer: "Site model says radar [1]." });
    expect(await json(await askWith(q, { provider: "openai", apiKey: KEY }))).toMatchObject({ cached: true, answer: "Visitor model says radar [1]." });
    // A question worded like another model's key still gets its own entry.
    expect(await json(await askWith(`openai/gpt-6-luna|0.45|p6|${q}`))).toMatchObject({ cached: false });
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
      texts.push(await (await askWith(`leak check ${status}`, { provider: "openai", apiKey: KEY })).text());
      texts.push(await (await post("/api/records/PICK-1/starter", { ai: { provider: "groq", apiKey: KEY } })).text());
    }
    const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND sql NOT LIKE '%VIRTUAL%' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").all<{ name: string }>();
    for (const { name } of tables.results) texts.push(JSON.stringify((await env.DB.prepare(`SELECT * FROM "${name}"`).all()).results));
    expect(tables.results.map((t) => t.name)).toEqual(expect.arrayContaining(["ask_cache", "ask_log"]));
    expect([...texts, ...logged].filter((t) => t.includes(KEY))).toEqual([]);
  });

  it("says what is wrong with the visitor's provider instead of 'Ask is resting'", async () => {
    const cases: [number, RegExp][] = [[401, /OpenAI rejected your API key/], [429, /out of credit or over its limit/], [404, /could not run this model/]];
    for (const [status, msg] of cases) {
      reply = () => new Response("{}", { status });
      const r = await askWith("broken provider", { provider: "openai", apiKey: KEY });
      expect(r.status).toBe(502);
      expect((await json(r)).error).toMatch(msg);
    }
    // Gemini's real reply to a bad key is a 400.
    reply = () => Response.json([{ error: { code: 400, message: "Please pass a valid API key", status: "INVALID_ARGUMENT" } }], { status: 400 });
    expect((await json(await askWith("broken provider", { provider: "gemini", apiKey: KEY }))).error).toBe("Google Gemini rejected your API key");
    expect(await env.DB.prepare("SELECT count(*) c FROM ask_cache").first()).toEqual({ c: 0 });
  });

  it("refuses an unknown provider, an unlisted model and a missing key before any AI call", async () => {
    for (const ai of [{ provider: "evil" }, { provider: "openai", model: "gpt-99", apiKey: KEY }, { provider: "workers-ai", model: "gpt-6-luna" }, { provider: "openai" }, { provider: "openai", apiKey: "a b\r\nx: y" }, "openai"])
      expect((await askWith("refused", ai)).status).toBe(400);
    expect(aiCalls).toEqual([]);
    expect(outside).toEqual([]);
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
    await askWith("budget own key", { provider: "openai", apiKey: KEY });
    expect(await models()).toEqual([ASK_LLM_MODEL]);
    await env.DB.prepare("UPDATE event_state SET spend_usd=150 WHERE id=1").run();
    expect((await askWith("over budget")).status).toBe(503);
  });
});

describe("POST /api/records/:id/starter (rewrite with a picked model)", () => {
  const url = "/api/records/PICK-1/starter";

  it("the picked provider writes it, and the shared starter is untouched", async () => {
    content = "Is the shared question fair?";
    reply = () => Response.json({ choices: [{ message: { content: "Did the visitor's model ask this?" } }] });
    expect((await json(await send(url))).question).toBe("Is the shared question fair?");
    const own = await json(await post(url, { ai: { provider: "groq", apiKey: KEY } }));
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
