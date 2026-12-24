// Disclosure Day event mode — plan §3.5 (/ask surge), §3.6 (spend cap),
// §5.3 (social emergency override). One flag flips banner + lightweight
// homepage + cache profile + /ask degrade + social override together.
//
// Approvals (Hector, 2026-12-24):
//   "All go, i pay afford 150usd for alien landing earth"
//     → /ask event-total hard cap US$150, social emergency override pre-approved.
//   「批准 Emma 喺 realufo repo 開 branch、改檔、跑 tests、local commit
//     （唔 push/deploy）」 → this implementation.
// Activation authority stays Hector's tap (plan §1.4). The 30-minute
// unreachable fallback may flip TECHNICAL parts only (banner/homepage/cache/
// /ask degrade); social override never activates without Hector.
//
// Neuron price verified 2026-12-24 against Cloudflare Workers AI pricing
// docs: US$0.011 per 1,000 neurons above the 10,000/day free allocation.
// Accounting is call-level from each response's usage.neurons — never the
// GraphQL total (plan §3.1: GraphQL totalNeurons ≠ billable).
import type { Env } from "../env";
import { sendMessage } from "./tg";

export const ASK_EVENT_BUDGET_USD = 150;
export const NEURON_USD = 0.011 / 1000;
export const EVENT_TTL_MS = 72 * 3600_000;
export const SOCIAL_DAILY_CEILING = 6; // per platform, replaces normal 1/day

export type EventLevel = "off" | "L2" | "L3";
export interface EventState {
  level: EventLevel;
  active: boolean; // L2/L3 and not expired
  technicalOnly: boolean; // fallback-activated: social override stays off
  banner: string | null;
  spendUsd: number;
  expiresAt: string | null;
}

type Row = {
  level: string; activated_by: string | null; expires_at: string | null;
  banner_text: string | null; spend_usd: number;
  alert50: number; alert80: number; alert100: number;
};

const OFF: EventState = { level: "off", active: false, technicalOnly: false, banner: null, spendUsd: 0, expiresAt: null };

export async function getEventState(env: Env, now = Date.now()): Promise<EventState> {
  try {
    const r = await env.DB.prepare(
      "SELECT level,activated_by,expires_at,banner_text,spend_usd,alert50,alert80,alert100 FROM event_state WHERE id=1"
    ).first<Row>();
    if (!r || (r.level !== "L2" && r.level !== "L3")) return OFF;
    const expired = r.expires_at != null && Date.parse(r.expires_at) <= now;
    if (expired) return { ...OFF, spendUsd: r.spend_usd };
    return {
      level: r.level, active: true,
      technicalOnly: r.activated_by !== "hector",
      banner: r.banner_text, spendUsd: r.spend_usd, expiresAt: r.expires_at,
    };
  } catch {
    return OFF; // pre-migration / D1 trouble: normal site, never broken by event code
  }
}

// One-key flip. by="hector" enables everything incl. social override;
// by="fallback" (30-min unreachable) is technical-only. A fresh activation
// resets event-total spend + alert flags; deactivate is the kill switch.
export async function setEventMode(
  env: Env,
  opts: { level: EventLevel; by?: "hector" | "fallback"; banner?: string | null },
  now = Date.now()
): Promise<EventState> {
  if (opts.level === "off") {
    await env.DB.prepare(
      "UPDATE event_state SET level='off',activated_by=NULL,activated_at=NULL,expires_at=NULL,banner_text=NULL,updated_at=datetime('now') WHERE id=1"
    ).run();
  } else {
    const iso = (ms: number) => new Date(ms).toISOString();
    await env.DB.prepare(
      `UPDATE event_state SET level=?,activated_by=?,activated_at=?,expires_at=?,banner_text=?,
         spend_usd=0,alert50=0,alert80=0,alert100=0,updated_at=datetime('now') WHERE id=1`
    ).bind(opts.level, opts.by ?? "hector", iso(now), iso(now + EVENT_TTL_MS), opts.banner ?? null).run();
  }
  return getEventState(env, now);
}

// ── /ask budget + degrade ladder (§3.5/§3.6) ──────────────────────────────
export const neuronsToUsd = (neurons: number) => Math.max(0, neurons) * NEURON_USD;
export const usageNeurons = (out: unknown): number => {
  const n = (out as { usage?: { neurons?: unknown } } | null)?.usage?.neurons;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
};

export type Degrade = "full" | "tight" | "cached-only" | "resting";
export function degradeLevel(spendUsd: number, cap = ASK_EVENT_BUDGET_USD): Degrade {
  const f = cap > 0 ? spendUsd / cap : 1;
  if (f >= 1) return "resting";
  if (f >= 0.8) return "cached-only";
  if (f >= 0.5) return "tight";
  return "full";
}

// Record one AI call's cost against the event total; fire each of the
// 50/80/100% alerts exactly once (flag-guarded in D1). Alert delivery is
// best-effort Telegram to the owner + structured log; never throws.
export async function recordAskSpend(env: Env, model: string, neurons: number): Promise<number> {
  const usd = neuronsToUsd(neurons);
  if (usd <= 0) return 0;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO event_ask_spend(model,neurons,usd) VALUES(?,?,?)").bind(model, neurons, usd),
    env.DB.prepare("UPDATE event_state SET spend_usd=spend_usd+? WHERE id=1").bind(usd),
  ]);
  const r = await env.DB.prepare("SELECT spend_usd,alert50,alert80,alert100 FROM event_state WHERE id=1").first<Row>();
  if (!r) return usd;
  for (const pct of [50, 80, 100] as const) {
    const flag = pct === 50 ? r.alert50 : pct === 80 ? r.alert80 : r.alert100;
    if (r.spend_usd >= (ASK_EVENT_BUDGET_USD * pct) / 100 && !flag) {
      await env.DB.prepare(`UPDATE event_state SET alert${pct}=1 WHERE id=1`).run();
      const msg = `⚠️ RealUFO /ask event budget ${pct}%: US$${r.spend_usd.toFixed(2)} / US$${ASK_EVENT_BUDGET_USD} — degrade=${degradeLevel(r.spend_usd)}`;
      console.log(JSON.stringify({ eventAlert: true, pct, spendUsd: r.spend_usd }));
      if (env.TELEGRAM_OWNER_ID && env.TELEGRAM_BOT_TOKEN)
        await sendMessage(env, env.TELEGRAM_OWNER_ID, msg).catch(() => {});
    }
  }
  return usd;
}

// Hot-question skeleton (§3.5): the questions everyone asks on the day.
// Answers are filled with verified facts at activation — a null answer is
// NEVER served; it only lists the question as a cached-answer entry point.
// Serving an unfilled skeleton would be fabricating on the worst possible day.
export interface HotQuestion { q: string; answer: string | null; source: string }
export const HOT_QUESTIONS: HotQuestion[] = [
  { q: "Is it real?", answer: null, source: "/disclosure" },
  { q: "What was officially announced?", answer: null, source: "/releases" },
  { q: "Where can I read the primary source?", answer: null, source: "/archive" },
  { q: "Did they say anything about aliens?", answer: null, source: "/disclosure" },
  { q: "What does the archive already have on this?", answer: null, source: "/archive" },
  { q: "When is the next release?", answer: null, source: "/releases" },
];
export const hotAnswerFor = (normalizedQ: string): HotQuestion | null =>
  HOT_QUESTIONS.find((h) => h.answer && h.q.toLowerCase() === normalizedQ.toLowerCase()) ?? null;

// ── Social emergency override (§5.3) ──────────────────────────────────────
// Pre-approved by Hector 2026-12-24, scope frozen here: three content
// classes only, English only, source/explainer link mandatory, 6/day/
// platform ceiling, 72h expiry, kill switch = event flag off. Anything
// outside scope is HELD for per-post approval — never silently published.
export const SOCIAL_CATEGORIES = ["official-fact", "archive-explainer", "status"] as const;
export type SocialCategory = (typeof SOCIAL_CATEGORIES)[number];

export interface SocialDraft { platform: string; category?: string; text: string; sourceUrl?: string }
export interface SocialVerdict { ok: boolean; reason: string }

// English-only lint: CJK/kana/hangul characters beyond a stray quoted name
// mean the draft is not English social copy (standing rule).
export const looksEnglish = (text: string) => {
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;
  return cjk <= 2;
};

export function validateSocialDraft(d: SocialDraft): SocialVerdict {
  if (!d.platform?.trim()) return { ok: false, reason: "platform required" };
  if (!SOCIAL_CATEGORIES.includes(d.category as SocialCategory))
    return { ok: false, reason: `category must be one of ${SOCIAL_CATEGORIES.join("/")}` };
  if (!d.text?.trim()) return { ok: false, reason: "text required" };
  if (!looksEnglish(d.text)) return { ok: false, reason: "English only" };
  const url = d.sourceUrl ?? d.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) return { ok: false, reason: "primary source or explainer link required" };
  try { new URL(url); } catch { return { ok: false, reason: "source link is not a valid URL" }; }
  return { ok: true, reason: "within pre-approved scope" };
}

// Full guardrail: event active + Hector-activated (never fallback) + draft
// in scope + under today's ceiling. Every verdict is audit-logged with the
// full draft copy (plan §5.3: Hector sees everything after the fact).
export async function guardSocialOverride(env: Env, d: SocialDraft, now = Date.now()): Promise<SocialVerdict> {
  const state = await getEventState(env, now);
  let verdict: SocialVerdict;
  if (!state.active) verdict = { ok: false, reason: "event mode off or expired — per-post approval applies" };
  else if (state.technicalOnly) verdict = { ok: false, reason: "fallback activation is technical-only — social needs Hector" };
  else {
    verdict = validateSocialDraft(d);
    if (verdict.ok) {
      const c = await env.DB.prepare(
        "SELECT count(*) c FROM event_social_log WHERE platform=? AND status='approved' AND created_at>=date('now')"
      ).bind(d.platform).first<{ c: number }>();
      if ((c?.c ?? 0) >= SOCIAL_DAILY_CEILING)
        verdict = { ok: false, reason: `daily ceiling ${SOCIAL_DAILY_CEILING}/platform reached` };
    }
  }
  await env.DB.prepare(
    "INSERT INTO event_social_log(platform,category,text,source_url,status,reason) VALUES(?,?,?,?,?,?)"
  ).bind(d.platform ?? "", d.category ?? null, d.text ?? "", d.sourceUrl ?? null,
    verdict.ok ? "approved" : "held", verdict.reason).run().catch(() => {});
  return verdict;
}

// ── Banner + lightweight homepage + cache profile (§3.2/§3.3) ─────────────
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const eventBannerHtml = (state: EventState) =>
  state.active && state.banner
    ? `<div role="alert" style="background:#7f1d1d;color:#fff;padding:12px 16px;font:600 15px/1.4 system-ui;text-align:center">${esc(state.banner)} <a href="/disclosure" style="color:#fecaca">Verified updates →</a></div>`
    : "";

// L3 lightweight homepage: static, no SPA bundle, archive-first links.
// Served only while event mode is L3; flag off restores the normal home.
export const lightweightHomeHtml = (state: EventState) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RealUFO — Verified UFO/UAP Archive</title>
<meta name="description" content="Declassified UFO/UAP documents, mirrored from official releases. Verified updates during the event.">
<link rel="canonical" href="https://realufo.org/"></head>
<body style="margin:0;background:#0a0a0f;color:#e5e7eb;font:16px/1.6 system-ui">
${eventBannerHtml(state)}
<main style="max-width:720px;margin:0 auto;padding:32px 20px">
<h1>RealUFO</h1>
<p>High traffic right now — serving the lightweight archive. Every claim here links to its primary source.</p>
<ul>
<li><a href="/disclosure" style="color:#93c5fd">Disclosure — what is verified, what is not</a></li>
<li><a href="/releases" style="color:#93c5fd">Latest official releases</a></li>
<li><a href="/archive" style="color:#93c5fd">Full declassified archive</a></li>
<li><a href="/ask" style="color:#93c5fd">Ask the Archive</a></li>
<li><a href="/boards" style="color:#93c5fd">Boards</a></li>
</ul></main></body></html>`;

// Event cache profile: longer edge TTL + SWR so navigations are edge-served.
export const eventCacheControl = (state: EventState) =>
  state.active
    ? "public, max-age=0, s-maxage=900, stale-while-revalidate=86400"
    : "public, max-age=0, s-maxage=300, stale-while-revalidate=86400";
