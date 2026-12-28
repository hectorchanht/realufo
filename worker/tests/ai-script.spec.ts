// AI text reaches a Traditional reader in Traditional, whatever the model wrote (conv-690).
import { env } from "cloudflare:test";
import { findScriptLeaks } from "@dawn-studio/zh-convert";
import { beforeAll, beforeEach, expect, it } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";

const RAW = "雷达目标消失代表什么？";
const HANT_Q = "羅斯威爾發生了什麼事？";
const HANS_Q = "罗斯威尔发生了什么事？";

let llmOut = "";
const AI = {
  run: async (_model: string, input: any) =>
    input.text ? { data: [[0.1, 0.2]] } : input.contexts ? { response: [] } : { response: llmOut },
};
const VECTORIZE = {
  query: async () => ({ matches: [{ id: "a", score: 0.9, metadata: { record_id: "SCRIPT-1", page: 1, text: "Radar contact vanished." } }] }),
};
const call = async (path: string) =>
  (await (await worker.fetch(
    new Request(`https://x${path}`, { headers: { "X-Anon-Id": "script-tester" } }),
    { ...env, AI, VECTORIZE, FEATURE_ASK: "on" } as any,
    {} as any,
  )).json()) as any;

beforeAll(async () => {
  await seedTestDB(env.DB);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO records(id,archive,agency,title,kind,status) VALUES('SCRIPT-1','aaro','AARO','Radar memo','pdf','live')"),
    env.DB.prepare("INSERT INTO record_text(record_id,pages,total_pages,ai_summary) VALUES('SCRIPT-1','[]',1,'A radar contact vanished.')"),
  ]);
});
beforeEach(async () => {
  llmOut = RAW;
  await env.DB.prepare("DELETE FROM ask_cache").run();
});

it("starter: Traditional when written, and when an older cache entry is Simplified", async () => {
  const path = "/api/records/SCRIPT-1/starter?lang=zh-Hant";
  expect(await call(path)).toEqual({ question: "雷達目標消失代表什麼？", cached: false });
  await env.DB.prepare("UPDATE ask_cache SET answer=?").bind(JSON.stringify({ question: RAW })).run();
  expect(await call(path)).toEqual({ question: "雷達目標消失代表什麼？", cached: true });
});

it("ask: a Traditional question gets a Traditional answer, fresh, cached and shared", async () => {
  llmOut = "雷达目标突然消失，没有解释 [1]。";
  const path = `/api/ask?q=${encodeURIComponent(HANT_Q)}`;
  const fresh = await call(path);
  expect(fresh.answer).toContain("雷達目標突然消失，沒有解釋");
  await env.DB.prepare("UPDATE ask_cache SET answer=json_set(answer,'$.answer',?)").bind(llmOut).run();
  const hit = await call(path);
  expect(hit.cached).toBe(true);
  expect(await findScriptLeaks(hit.answer, "zh-Hant")).toEqual([]);
  await env.DB.prepare("UPDATE ask_log SET public=1, answer=json_set(answer,'$.answer',?) WHERE id=?").bind(llmOut, fresh.log_id).run();
  expect(await findScriptLeaks((await call(`/api/asks/${fresh.log_id}`)).answer, "zh-Hant")).toEqual([]);
});

it("ask: a Simplified question keeps its Simplified answer, and English is untouched", async () => {
  llmOut = "雷达目标消失 [1]。";
  expect((await call(`/api/ask?q=${encodeURIComponent(HANS_Q)}`)).answer).toContain("雷达目标消失");
  llmOut = "The contact vanished [1].";
  expect((await call("/api/ask?q=what%20happened%20to%20the%20radar%20contact")).answer).toContain("The contact vanished");
});
