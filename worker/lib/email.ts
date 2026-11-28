// Email alerts via Resend: sending helper + new-file digest cron.
// Free tier: 100 emails/day — digest caps at 100 recipients per tick.
import type { Env } from "../env";
import { getState, setState } from "./push";

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;
export const emailOn = (env: Env) => !!env.RESEND_API_KEY;
const FROM = (env: Env) => env.EMAIL_FROM || "RealUFO <alerts@realufo.org>";

export async function sendEmail(env: Env, to: string, subject: string, html: string, text?: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      // Every Dawn email ships BOTH parts: HTML for rich clients, a clean
      // plain-text rendering for text-only clients and better deliverability.
      body: JSON.stringify({ from: FROM(env), to: [to], subject, html, text: text ?? htmlToText(html) }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** Readable plain-text rendering of a shell() HTML message: links become
 *  "label (url)", block tags become line breaks, entities are decoded. */
export function htmlToText(html: string): string {
  const decoded = html
    .replace(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, url: string, label: string) => {
      const clean = label.replace(/<[^>]+>/g, "").trim();
      return clean && clean !== url ? `${clean} (${url})` : url;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<hr[^>]*>/gi, "\n---\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&middot;/g, "·")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
  return decoded
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The united Dawn formal email shell (same shape as @dawn-studio/auth's
// buildSignInEmail): dark ground, branded header, a bordered card holding a
// formal greeting + the message, and the formal two-line footer ending
// "RealUFO · Dawn Studio · realufo.org". RealUFO keeps its own identity:
// brand green #4df0a6, the REALUFO.ORG eyebrow, and its archive voice in the
// content sections the callers pass in. Also used for the small browser
// result pages (confirm / unsubscribe), which wear the same shell.
export function shell(title: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;padding:0;background-color:#07080c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;">
<div style="text-align:center;margin-bottom:24px;">
<div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:2px;color:#4df0a6;margin-bottom:6px;">REALUFO.ORG</div>
<span style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.5px;">RealUFO</span>
</div>
<div style="background-color:#101318;border:1px solid #1c2027;border-radius:16px;padding:32px 28px;color:#d7dce3;">
<p style="color:#ffffff;font-size:16px;margin:0 0 16px;">Hi there,</p>
<h1 style="font-size:22px;line-height:1.3;color:#fff;margin:0 0 16px;">${title}</h1>
${body}
</div>
<p style="color:#6b7280;font-size:12px;line-height:1.6;text-align:center;margin:24px 0 8px;">Declassified UAP archive — the files, in full, from <a href="https://realufo.org" style="color:#4df0a6;text-decoration:none;">realufo.org</a>.</p>
<p style="color:#525252;font-size:12px;text-align:center;margin:0;">RealUFO &middot; Dawn Studio &middot; realufo.org</p>
</div>
</body></html>`;
}

// Cron: email digest for records that went live since the last run.
// Mirrors pushNewFiles' watermark pattern.
export async function emailNewFiles(env: Env) {
  if (!emailOn(env)) return;
  const newest = (await env.DB.prepare("SELECT max(created_at) m FROM records WHERE status='live'").first<{ m: string | null }>())?.m;
  if (!newest) return;
  const wm = await getState(env, "email_new_files");
  if (wm && newest <= wm) return;
  await setState(env, "email_new_files", newest);
  if (!wm) return; // first run: no backlog flood
  const { results: recs } = await env.DB.prepare(
    `SELECT r.id, r.title, coalesce(a.label, r.archive) src FROM records r LEFT JOIN archives a ON a.id=r.archive
     WHERE r.status='live' AND r.created_at>? AND r.created_at<=? ORDER BY r.created_at DESC LIMIT 20`,
  ).bind(wm, newest).all<{ id: string; title: string; src: string }>();
  if (!recs.length) return;
  const { results: subs } = await env.DB.prepare(
    "SELECT email, token FROM email_subscribers WHERE status='confirmed' LIMIT 100",
  ).all<{ email: string; token: string }>();
  if (!subs.length) return;
  const one = recs.length === 1;
  const subject = one ? `New file: ${recs[0].id}` : `${recs.length} new files in the archive`;
  const items = recs.map((r) =>
    `<li style="margin:6px 0"><a href="https://realufo.org/doc/${encodeURIComponent(r.id)}" style="color:#4df0a6">${esc(r.id)}</a> <span style="color:#6b7280">· ${esc(r.src)}</span></li>`).join("");
  for (const s of subs) {
    const unsub = `https://realufo.org/api/email/unsubscribe?token=${s.token}`;
    await sendEmail(env, s.email, subject, shell(subject,
      `<ul style="font-size:14px;padding-left:18px">${items}</ul><p style="font-size:11px;color:#6b7280"><a href="${unsub}" style="color:#6b7280">unsubscribe</a></p>`));
  }
}
