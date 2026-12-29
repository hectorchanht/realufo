// worker/tests/tg-nlu.spec.ts — free-text owner replies: classifier guard rails, then the webhook acting on them.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { createJob, setMessages, streamPaused } from "../lib/jobs";
import { classifyIntent, PORTAL_STREAMS } from "../lib/tg-nlu";

const says = (response: unknown) => ({ run: async () => ({ response }) });
const classify = (response: unknown) => classifyIntent({ AI: says(response) } as any, "text", null);

describe("classifyIntent", () => {
  it("finds the JSON inside chatter and lower-cases the edit field", async () => {
    expect(await classify('Sure! {"intent":"edit","field":"Title","value":"外星人檔案","confidence":0.9} done'))
      .toEqual({ intent: "edit", field: "title", value: "外星人檔案", confidence: 0.9 });
  });

  it("low, missing or non-numeric confidence never acts", async () => {
    expect(await classify('{"intent":"approve","confidence":0.59}')).toEqual({ intent: "unknown", confidence: 0.59 });
    expect((await classify('{"intent":"approve"}')).intent).toBe("unknown");
    expect((await classify('{"intent":"approve","confidence":"0.99"}')).intent).toBe("unknown");
    expect(await classify('{"intent":"approve","confidence":0.6}')).toEqual({ intent: "approve", confidence: 0.6 });
  });

  it("clamps confidence to 1", async () => {
    expect(await classify('{"intent":"skip","confidence":95}')).toEqual({ intent: "skip", confidence: 1 });
  });

  it("bad output, an unlisted intent or an edit without a field → unknown", async () => {
    for (const r of ["approve", "", "{not json}", '{"intent":"delete_all","confidence":1}', '{"intent":"edit","value":"x","confidence":1}'])
      expect((await classify(r)).intent, r).toBe("unknown");
  });

  it("AI outage → unknown at zero confidence, no throw", async () => {
    const AI = { run: async () => { throw new Error("AI down"); } };
    expect(await classifyIntent({ AI } as any, "ok", null)).toEqual({ intent: "unknown", confidence: 0 });
  });

  it("normalises the stream: plural → singular, absent → all", async () => {
    expect(await classify('{"intent":"pause","stream":"Shorts","confidence":0.9}')).toMatchObject({ stream: "short" });
    expect(await classify('{"intent":"resume","confidence":0.9}')).toMatchObject({ intent: "resume", stream: "all" });
  });

  it("sends the job context and at most 300 characters of the reply", async () => {
    let user = "";
    const AI = { run: async (_m: string, a: any) => { user = a.messages[1].content; return { response: "{}" }; } };
    await classifyIntent({ AI } as any, "x".repeat(1000), { id: 7, kind: "post", stream: "pick", ref: "R-1", caption: "cap" } as any);
    expect(user).toContain("Job #7 kind=post stream=pick ref=R-1 caption=cap");
    expect(user.match(/x+$/)![0]).toHaveLength(300);
  });
});

describe("webhook acts on the intent", () => {
  const OFF = Object.fromEntries(["FB", "IG", "THREADS", "BSKY", "YT", "TIKTOK", "TG"].map((s) => ["FEATURE_SOCIAL_" + s, "off"]));
  const E = (ai: unknown) => ({
    ...env, ...OFF, FEATURE_PUSH: "off", X_POLLS: "", FEATURE_X: "dry", FEATURE_GATE: "on", X_MONTHLY_USD_CAP: "10",
    X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_SECRET: "ts",
    TELEGRAM_BOT_TOKEN: "T0K", TELEGRAM_OWNER_ID: "777", TELEGRAM_WEBHOOK_SECRET: "hook", AI: says(ai),
  }) as any;
  let sent: any[] = [];
  const send = (e: any, text: string, to?: number) =>
    worker.fetch(new Request("https://realufo.org/__tg", {
      method: "POST", headers: { "x-telegram-bot-api-secret-token": "hook", "content-type": "application/json" },
      body: JSON.stringify({ message: { message_id: 200, from: { id: 777 }, chat: { id: 777 }, text, ...(to ? { reply_to_message: { message_id: to } } : {}) } }),
    }), e, {} as any);
  const LINK = "https://realufo.org/doc/NLU-1";
  const mk = async (ref = "NLU-1", msg = 101, stream = "pick") => {
    const text = `Look at this\n${LINK}`;
    const j = (await createJob(E("{}"), { kind: "post", stream, ref, status: "post_wait", caption: text, media: null,
      payload: { x: { stream, ref, text, ai: false, media: null, cost: 0.2 } } }))!;
    await setMessages(E("{}"), j.id, [msg]);
    return j;
  };
  const row = (id: number) => env.DB.prepare("SELECT status, caption, version FROM bot_jobs WHERE id=?").bind(id).first<any>();

  beforeAll(() => seedTestDB(env.DB));
  beforeEach(async () => {
    for (const t of ["bot_job_versions", "bot_jobs", "social_posts", "x_posts", "bot_settings"]) await env.DB.prepare(`DELETE FROM ${t}`).run();
    sent = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      if (!String(u).startsWith("https://api.telegram.org/")) throw new Error("unexpected fetch " + u);
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 300 + sent.length } }));
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("approve posts the job", async () => {
    const j = await mk();
    await send(E('{"intent":"approve","confidence":0.95}'), "ok", 101);
    expect((await row(j.id)).status).toBe("posted");
  });

  it("skip drops the job and posts nothing", async () => {
    const j = await mk();
    await send(E('{"intent":"skip","confidence":0.95}'), "唔要", 101);
    expect((await row(j.id)).status).toBe("skipped");
    expect((await env.DB.prepare("SELECT count(*) c FROM x_posts").first<any>()).c).toBe(0);
  });

  it("edit replaces the head text, keeps the link, and waits for approval again", async () => {
    const j = await mk();
    await send(E('{"intent":"edit","field":"caption","value":"New words","confidence":0.9}'), "caption: New words", 101);
    expect(await row(j.id)).toEqual({ status: "post_wait", caption: `New words\n${LINK}`, version: 2 });
  });

  it("a bare message with several jobs waiting acts on none of them", async () => {
    const a = await mk(), b = await mk("NLU-2", 102, "manual") /* one waiting job per stream */;
    await send(E('{"intent":"approve","confidence":0.99}'), "ok");
    expect([(await row(a.id)).status, (await row(b.id)).status]).toEqual(["post_wait", "post_wait"]);
    expect(sent.at(-1).text).toContain("Several jobs are waiting");
  });

  it("a reply to an unknown preview never approves the job that is waiting", async () => {
    const j = await mk();
    await send(E('{"intent":"approve","confidence":0.99}'), "ok", 999);
    expect((await row(j.id)).status).toBe("post_wait");
  });

  it("pause one stream, then resume all", async () => {
    await mk();
    await send(E('{"intent":"pause","stream":"shorts","confidence":0.95}'), "pause shorts", 101);
    const paused = async () => Promise.all(PORTAL_STREAMS.map((s) => streamPaused(E("{}"), s)));
    expect(await paused()).toEqual(PORTAL_STREAMS.map((s) => s === "short"));
    await send(E('{"intent":"resume","stream":"all","confidence":0.95}'), "resume all", 101);
    expect((await paused()).some(Boolean)).toBe(false);
  });
});
