import { createExecutionContext, createScheduledController, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import worker from "../index";
import { overDailyCap, pruneRateEvents } from "../lib/ratelimit";
import { seedTestDB } from "./helpers";

beforeAll(() => seedTestDB(env.DB));

const add = (actor: string, age: string) =>
  env.DB.prepare("INSERT INTO rate_events(actor_id, action, created_at) VALUES(?,'ask',datetime('now',?))").bind(actor, age).run();
const actors = async () =>
  (await env.DB.prepare("SELECT actor_id a FROM rate_events ORDER BY id").all<{ a: string }>()).results.map((r) => r.a);

it("the cron deletes rate rows older than a day and keeps those a limit still reads", async () => {
  await add("ip:old", "-25 hours");
  await add("old", "-3 days");
  await add("ip:fresh", "-1 seconds");
  await add("fresh", "-23 hours");
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController(), { ...env, FEATURE_X: "off" } as any, ctx);
  await waitOnExecutionContext(ctx);
  expect(await actors()).toEqual(["ip:fresh", "fresh"]);
});

it("works through a backlog larger than one batch, and the daily cap still counts today's rows", async () => {
  await env.DB.prepare("DELETE FROM rate_events").run();
  for (let i = 0; i < 7; i++) await add("ip:b" + i, "-2 days");
  await add("today", "-0 seconds");
  expect(await pruneRateEvents(env as any, 3)).toBe(7);
  expect(await actors()).toEqual(["today"]);
  expect(await overDailyCap({ ...env, ASK_DAILY_MAX: "1" } as any)).toBe(true);
});
