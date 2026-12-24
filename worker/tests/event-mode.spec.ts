import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import {
  degradeLevel, neuronsToUsd, validateSocialDraft, guardSocialOverride,
  setEventMode, getEventState, recordAskSpend, ASK_EVENT_BUDGET_USD,
} from "../lib/eventMode";

beforeAll(() => seedTestDB(env.DB));
beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM event_social_log"),
    env.DB.prepare("DELETE FROM event_ask_spend"),
    env.DB.prepare("UPDATE event_state SET level='off',spend_usd=0,alert50=0,alert80=0,alert100=0 WHERE id=1"),
  ]);
});

const flip = (body: unknown, token = "sekret") =>
  worker.fetch(new Request("https://x/__event", {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }), { ...env, ADMIN_TOKEN: "sekret" } as any, {} as any);

describe("event mode flag", () => {
  it("flip requires admin token; hector activation enables, off is kill switch", async () => {
    expect((await flip({ level: "L2" }, "wrong")).status).toBe(404);
    const r = await flip({ level: "L2", by: "hector", banner: "Verified updates." });
    expect(r.status).toBe(200);
    const s = await getEventState(env as any);
    expect(s.active).toBe(true); expect(s.technicalOnly).toBe(false); expect(s.banner).toContain("Verified");
    await flip({ level: "off" });
    expect((await getEventState(env as any)).active).toBe(false);
  });
  it("fallback activation is technical-only; 72h expiry ends it", async () => {
    const now = Date.now();
    await setEventMode(env as any, { level: "L3", by: "fallback" }, now);
    expect((await getEventState(env as any, now)).technicalOnly).toBe(true);
    expect((await getEventState(env as any, now + 73 * 3600_000)).active).toBe(false);
  });
  it("normal day: inactive by default (regression)", async () => {
    expect((await getEventState(env as any)).active).toBe(false);
    const r = await worker.fetch(new Request("https://x/api/event"), env as any, {} as any);
    expect(((await r.json()) as any).active).toBe(false);
  });
});

describe("/ask budget + degrade", () => {
  it("neuron pricing + ladder boundaries", () => {
    expect(neuronsToUsd(1000)).toBeCloseTo(0.011);
    expect(degradeLevel(0)).toBe("full");
    expect(degradeLevel(ASK_EVENT_BUDGET_USD * 0.5)).toBe("tight");
    expect(degradeLevel(ASK_EVENT_BUDGET_USD * 0.8)).toBe("cached-only");
    expect(degradeLevel(ASK_EVENT_BUDGET_USD)).toBe("resting");
    expect(degradeLevel(ASK_EVENT_BUDGET_USD * 2)).toBe("resting");
  });
  it("spend accumulates event-total; alerts fire once each", async () => {
    await setEventMode(env as any, { level: "L2", by: "hector" });
    await recordAskSpend(env as any, "m", 12_000_000); // US$132 → crosses 50+80
    let row = await env.DB.prepare("SELECT spend_usd,alert50,alert80,alert100 FROM event_state WHERE id=1").first<any>();
    expect(row.spend_usd).toBeCloseTo(132); expect(row.alert50).toBe(1); expect(row.alert80).toBe(1); expect(row.alert100).toBe(0);
    await recordAskSpend(env as any, "m", 10_000_000); // US$220 → crosses 100
    row = await env.DB.prepare("SELECT spend_usd,alert100 FROM event_state WHERE id=1").first<any>();
    expect(row.alert100).toBe(1);
    expect(degradeLevel(row.spend_usd)).toBe("resting");
  });
  it("cached-only/resting: /ask cache miss makes zero AI calls, honest 503", async () => {
    await setEventMode(env as any, { level: "L2", by: "hector" });
    await env.DB.prepare("UPDATE event_state SET spend_usd=? WHERE id=1").bind(ASK_EVENT_BUDGET_USD).run();
    let ai = 0;
    const r = await worker.fetch(
      new Request("https://x/api/ask?q=" + encodeURIComponent("what happened today exactly"), { headers: { "X-Anon-Id": "ev1" } }),
      { ...env, FEATURE_ASK: "on", AI: { run: async () => { ai++; return {}; } }, VECTORIZE: { query: async () => ({ matches: [] }) } } as any,
      {} as any
    );
    expect(r.status).toBe(503);
    expect(((await r.json()) as any).degrade).toBe("resting");
    expect(ai).toBe(0);
  });
});

describe("social emergency override guardrails", () => {
  const good = { platform: "X", category: "official-fact", text: "Agency confirmed the release. Source: https://example.gov/x" };
  it("draft validation: category, English, source link all mandatory", () => {
    expect(validateSocialDraft(good).ok).toBe(true);
    expect(validateSocialDraft({ ...good, category: "opinion" }).ok).toBe(false);
    expect(validateSocialDraft({ ...good, text: "官方已經確認咗呢件事 https://example.gov/x" }).ok).toBe(false);
    expect(validateSocialDraft({ ...good, text: "Agency confirmed it, trust me." }).ok).toBe(false);
  });
  it("held when event off / fallback; approved in scope; ceiling + audit log", async () => {
    expect((await guardSocialOverride(env as any, good)).ok).toBe(false); // off
    await setEventMode(env as any, { level: "L2", by: "fallback" });
    expect((await guardSocialOverride(env as any, good)).reason).toContain("technical-only");
    await setEventMode(env as any, { level: "L2", by: "hector" });
    for (let i = 0; i < 6; i++) expect((await guardSocialOverride(env as any, good)).ok).toBe(true);
    expect((await guardSocialOverride(env as any, good)).reason).toContain("ceiling");
    const log = await env.DB.prepare("SELECT status,count(*) c FROM event_social_log GROUP BY status").all<any>();
    expect(log.results.find((r) => r.status === "approved")?.c).toBe(6);
    expect(log.results.find((r) => r.status === "held")?.c).toBeGreaterThanOrEqual(3);
  });
});
