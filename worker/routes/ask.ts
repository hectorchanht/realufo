import type { Env } from "../env";
import { json, error } from "../lib/json";
import { thumbSql } from "../lib/db";
import { allowWrite, overDailyCap } from "../lib/ratelimit";
import { actorId } from "../lib/anon";
import { isoDate, wargovReleases } from "../lib/facets";
import { hubsFor } from "../lib/hubs";
import { longDate, pad2 } from "../lib/releases";
import { listHubsCached } from "./hubs";
import {
  ASK_EMBED_MODEL, ASK_LLM_MODEL, ASK_RERANK_MODEL, ASK_TOP_K, ASK_POOL, ASK_PER_RECORD, NOT_COVERED, RESTING,
  askHref, askIdOf, normalizeQuestion, cacheKey, buildMessages, cleanCitations, aiSourceOf,
  glossaryEntries, glossaryMatches, explainerMatches, type AskChunk,
} from "../lib/ask";
import { answerInScriptOf } from "../lib/aiScript";
import { checkPick, parseAi, parseKey, runLlm, type ReadyAi } from "../lib/askLlm";
import { liveModels, ProviderError, toAskModel } from "../lib/askList";
import { isDefaultPick, providerOf, type AskPick } from "../lib/askModels";
import { GLOSSARY_HTML } from "../lib/glossary";
import { PURSUE_SECTIONS } from "../lib/pursue";
import { getEventState, degradeLevel, recordAskSpend, usageNeurons, hotAnswerFor, HOT_QUESTIONS } from "../lib/eventMode";

type Hydrated = { id: string; title: string; kind: string; thumb: string | null };
const notCovered = () => ({ answer: NOT_COVERED, sources: [] as unknown[] });

// GET /api/ask?q= — Spec 3 §4.3. Order matters: flag, validate, cache (free),
// daily cap (records nothing), limiter, then the paid AI calls.
// POST /api/ask {q, ai?: {provider, model, apiKey?}} — the same, answered by the
// model the visitor picked (lib/askModels.ts). A body, because the key must stay out
// of URLs and logs. GET always uses the default model.
export async function ask(req: Request, env: Env) {
  if (env.FEATURE_ASK !== "on" && env.FEATURE_ASK !== "hidden") return error(503, RESTING);
  const sent = req.method === "POST" ? await req.json<any>().catch(() => null) : { q: new URL(req.url).searchParams.get("q") };
  const q = normalizeQuestion(typeof sent?.q === "string" ? sent.q : null);
  if (!q) return error(400, "question must be 3–300 characters");
  const ai = parseAi(sent.ai);
  if (typeof ai === "string") return error(400, ai);
  // Threshold and prompt version are part of the key so re-tuning either never serves stale answers.
  // p5: keyword retrieval also grounds answers in the /pursue explainer
  // sections (provenance, tranches, unresolved) — p4 answers predate it.
  // p6: grounding is transplanted onto vector chunks on dedupe collisions
  // and leads the grounded chunk — p5 cached some answers the LLM built
  // without ever seeing the explainer (and two with wrong attribution).
  // (p4: archive labels/agencies + site-glossary definitions, the PURSUE fix.)
  const min = Number(env.ASK_MIN_SCORE) || 0.45;
  // The picked model leads the key (never the visitor's API key), so models do not share
  // answers; the default keeps its old key. A default key starts with a number, so no
  // question can be worded to land on another model's entry.
  const key = `${isDefaultPick(ai) ? "" : `${ai.provider}/${ai.model}|`}${min}|p6|${cacheKey(q)}`;

  const hit = await env.DB.prepare("SELECT answer FROM ask_cache WHERE key=? AND created_at >= datetime('now','-7 days')")
    .bind(key)
    .first<{ answer: string }>();
  if (hit) {
    const b = JSON.parse(hit.answer);
    b.answer = await answerInScriptOf(q, b.answer);
    // Cache hits skip the limiter, so log one only if the browser is under its own limit.
    const log_id = (await allowWrite(env, req, "ask_hit"))
      ? await logAsk(env, req, q, { answer: b.answer, sources: b.sources ?? [], model: b.model }, true)
      : null;
    return json({ ...b, sources: await withHubs(env, req, b.sources ?? []), cached: true, log_id });
  }

  // Event mode (plan §3.5): cache above is always free. Hot-question
  // verified answers next (free), then the budget degrade ladder gates any
  // new paid call. Normal days: state inactive, path below unchanged.
  const event = await getEventState(env);
  if (event.active) {
    const hot = hotAnswerFor(q);
    if (hot) return json({ question: q, answer: hot.answer, sources: [], cached: true, hot: true, log_id: null });
    const degrade = degradeLevel(event.spendUsd);
    if (degrade === "resting" || degrade === "cached-only")
      return json(
        { error: "High demand — showing verified answers only right now.", degrade, hot: HOT_QUESTIONS.map((h) => h.q) },
        { status: 503 }
      );
    if (degrade === "tight" && !(await allowWrite({ ...env, RATE_MAX: "5" }, req, "ask_tight")))
      return error(429, "slow down — too many questions");
  }

  if (await overDailyCap(env)) return error(503, RESTING);
  if (!(await allowWrite(env, req, "ask"))) return error(429, "slow down — too many questions");

  let body: { question: string; answer: string; sources: unknown[]; model: AskPick };
  try {
    body = { question: q, model: { provider: ai.provider, model: ai.model }, ...(await answer(env, q, min, await checkPick(ai), event.active ? (m, n) => recordAskSpend(env, m, n) : undefined)) };
    body.answer = await answerInScriptOf(q, body.answer);
  } catch (e) {
    if (e instanceof ProviderError) return error(e.status, e.message);
    return error(503, RESTING);
  }
  // Only real answers are cached: a not-covered reply (e.g. asked mid-indexing)
  // must not stick for 7 days.
  if (body.sources.length)
    await env.DB.batch([
      env.DB.prepare("DELETE FROM ask_cache WHERE created_at < datetime('now','-7 days')"),
      env.DB.prepare("INSERT OR REPLACE INTO ask_cache(key,answer) VALUES(?,?)").bind(key, JSON.stringify(body)),
    ]);
  return json({
    ...body,
    sources: await withHubs(env, req, body.sources),
    cached: false,
    log_id: await logAsk(env, req, q, body, false),
  });
}

// POST /api/ask/models {provider, apiKey?} — the models that provider offers now, or its
// own reason why not (conv-697). A POST for the same reason as above: the key.
export async function askModels(req: Request, env: Env) {
  const sent = await req.json<any>().catch(() => null);
  const p = providerOf(sent?.provider);
  if (!p) return error(400, "unknown AI provider");
  const key = p.keyUrl ? parseKey(p.label, sent.apiKey) : { apiKey: undefined };
  if (typeof key === "string") return error(400, key);
  // Our own catalog is edge-cached and free; a visitor's key makes us call out every time.
  if (p.keyUrl && !(await allowWrite(env, req, "ask_models"))) return error(429, "slow down — too many requests");
  try {
    return json({ models: (await liveModels(p.id, key.apiKey)).models.map(toAskModel) });
  } catch (e) {
    if (e instanceof ProviderError) return error(e.status, e.message);
    throw e;
  }
}

// Hub links per source (hub pages Task 5b). Added per response, never stored in
// ask_cache, so cached answers follow the live hub list. Garnish only: any
// failure returns the sources unchanged.
async function withHubs(env: Env, req: Request, sources: unknown[]) {
  const list = sources as { record_id: string }[];
  if (!list.length) return sources;
  try {
    const ids = [...new Set(list.map((s) => s.record_id))];
    const [rows, hubList, releases] = await Promise.all([
      env.DB.prepare(
        `SELECT id,agency,location,incident_date,archive,doc_date FROM records WHERE id IN (${ids.map(() => "?").join(",")})`
      )
        .bind(...ids)
        .all<{ id: string; agency: string | null; location: string | null; incident_date: string | null; archive: string; doc_date: string | null }>(),
      listHubsCached(env, new URL(req.url).origin),
      wargovReleases(env),
    ]);
    const live = new Set(hubList.map((h) => `${h.kind}/${h.slug}`));
    const byId = new Map(rows.results.map((r) => [r.id, r]));
    return list.map((s) => {
      const r = byId.get(s.record_id);
      if (!r) return s;
      // Same rule as records.ts releaseOf: a war.gov file's doc_date is its release date.
      const date = r.archive === "wargov" && r.doc_date ? isoDate(r.doc_date) : null;
      const release = date ? (releases.find((x) => x.date === date)?.no ?? null) : null;
      return { ...s, hubs: hubsFor(r, release, live) };
    });
  } catch (e) {
    console.error("ask hub links failed", e);
    return sources;
  }
}

async function logAsk(env: Env, req: Request, q: string, data: { answer: string; sources: unknown[]; model?: AskPick }, cached: boolean) {
  // Frozen copy for shared pages; hub links are never stored (they follow the live hub list).
  const frozen = JSON.stringify({ answer: data.answer, sources: data.sources, model: data.model });
  const row = await env.DB.prepare("INSERT INTO ask_log(question,actor_id,sources,cached,answer) VALUES(?,?,?,?,?) RETURNING id")
    .bind(q, await actorId(req, env.ANON_SALT), data.sources.length, cached ? 1 : 0, frozen)
    .first<{ id: number }>();
  return row?.id ?? null;
}

// POST /api/ask/:id/public {public: boolean} — the asker shares (or unshares)
// their own answered question. Anything else is a 404 so ids can't be probed.
export async function setAskPublic(req: Request, env: Env, params: Record<string, string>) {
  const b = await req.json<any>().catch(() => ({}));
  if (typeof b.public !== "boolean") return error(400, "public must be true or false");
  const actor = await actorId(req, env.ANON_SALT);
  if (actor === "anon:none") return error(404, "not found");
  if (!(await allowWrite(env, req, "ask_share"))) return error(429, "slow down");
  const r = await env.DB.prepare(
    "UPDATE ask_log SET public=? WHERE id=? AND actor_id=? AND sources>0 AND (?=0 OR answer IS NOT NULL) RETURNING id, question"
  )
    .bind(b.public ? 1 : 0, Number(params.id) || 0, actor, b.public ? 1 : 0)
    .first<{ id: number; question: string }>();
  if (!r) return error(404, "not found");
  return json({ public: b.public, url: askHref(r.id, r.question) });
}

async function answer(env: Env, q: string, min: number, ai: ReadyAi, spend?: (model: string, neurons: number) => Promise<unknown>) {
  const embOut = await env.AI.run(ASK_EMBED_MODEL as any, { text: [q] } as any);
  await spend?.(ASK_EMBED_MODEL, usageNeurons(embOut));
  const emb = embOut as unknown as { data: number[][] };
  const res = await env.VECTORIZE.query(emb.data[0], { topK: ASK_POOL, returnMetadata: "all" });
  const strong = res.matches.filter((m) => m.score >= min && m.metadata?.record_id);
  // Dense retrieval can miss (or weakly rank) a term the archive names outright
  // ("PURSUE" scores below the threshold, and no record text contains the word
  // at all — it lives in the wargov archive's label and the site glossary):
  // merge keyword hits over titles/summaries/AI summaries/archive labels into
  // the pool, then let the reranker + LLM judge relevance as usual.
  const vec = strong.map((m) => ({
    record_id: String(m.metadata!.record_id),
    page: Number(m.metadata!.page) || 0,
    text: String(m.metadata!.text ?? ""),
  }));
  const seen = new Set(vec.map((r) => r.record_id));
  const kw = await keywordChunks(env, q).catch(() => [] as { record_id: string; page: number; text: string }[]);
  // Dedupe by record drops the keyword chunk when the same record also has a
  // vector chunk — and with it the glossary/explainer grounding riding on it
  // (proven 2026-10-27: "What is the PURSUE program?" with a vector hit on
  // the keyword-top record lost the definition entirely; "Where does
  // RealUFO's data come from?" failed live the same way). Transplant the
  // grounding lines onto the vector chunk instead of dropping them.
  for (const k of kw) {
    if (!seen.has(k.record_id)) continue;
    const g = k.text.match(/\n(Site (?:glossary:|explainer \(source: war\.gov\/UFO\):)[^\n]*(?:\nSite (?:glossary:|explainer \(source: war\.gov\/UFO\):)[^\n]*)*)/);
    if (!g) continue;
    const v = vec.find((r) => r.record_id === k.record_id)!;
    if (!v.text.includes(g[1])) {
      const nl = v.text.indexOf("\n");
      v.text = nl === -1 ? `${v.text}\n${g[1]}` : `${v.text.slice(0, nl)}\n${g[1]}${v.text.slice(nl)}`;
    }
  }
  const raw = [...vec, ...kw.filter((r) => !seen.has(r.record_id))];
  if (!raw.length) return notCovered();

  // Hydrate from D1; a chunk whose record was deleted is dropped.
  const ids = [...new Set(raw.map((r) => r.record_id))];
  const rows = await env.DB.prepare(
    `SELECT id,title,kind,${thumbSql("records.id")} thumb FROM records WHERE id IN (${ids.map(() => "?").join(",")})`
  )
    .bind(...ids)
    .all<Hydrated>();
  const byId = new Map(rows.results.map((r) => [r.id, r]));
  const pool = raw.filter((r) => byId.has(r.record_id));
  if (!pool.length) return notCovered();

  // Static-source grounding (glossary definition / explainer section) rides
  // on ONE keyword chunk, appended after a record summary the reranker may
  // score low against the question — for "Where does RealUFO's data come
  // from?" the live reranker dropped it from the top 8 and the LLM rightly
  // said not-covered (2026-10-27 live verify). The match was deterministic
  // (the question's own keywords hit the glossary/explainer keys), so pin
  // that chunk as source [1] and rerank only the rest.
  const grounded = pool.find((c) => c.text.includes("Site glossary:") || c.text.includes("Site explainer (source:"));
  const ranked = await rerank(env, q, grounded ? pool.filter((c) => c !== grounded) : pool, spend);
  const ordered = grounded ? [grounded, ...ranked] : ranked;

  const perRecord = new Map<string, number>();
  const chunks: AskChunk[] = ordered
    .filter((c) => {
      const k = (perRecord.get(c.record_id) ?? 0) + 1;
      perRecord.set(c.record_id, k);
      return k <= ASK_PER_RECORD;
    })
    .slice(0, ASK_TOP_K)
    .map((c, i) => ({ n: i + 1, ...c }));

  const out = await runLlm(env, ai, buildMessages(q, chunks, ai.model === ASK_LLM_MODEL), { maxTokens: 400, temperature: 0.2 });
  // Our budget counts our own calls; a call on the visitor's key is theirs.
  if (!ai.apiKey) await spend?.(ai.model, out.neurons);
  // After the spend record. A picked model that wrote nothing is not "the archive doesn't cover that".
  if (!out.text && !isDefaultPick(ai)) throw new ProviderError("That model sent back an empty answer — try another model");
  const { text, cited } = cleanCitations(out.text, chunks.length);
  if (!text || text === NOT_COVERED) return notCovered();
  const shown = cited.length ? chunks.filter((c) => cited.includes(c.n)) : chunks;
  return {
    answer: text,
    sources: shown.map((c) => {
      const r = byId.get(c.record_id)!;
      const ai = aiSourceOf(c.text);
      return { n: c.n, record_id: c.record_id, title: r.title, page: c.page, kind: r.kind, thumb: r.thumb ?? null, ...(ai && { ai }) };
    }),
  };
}

// Keyword fallback for answer(): distinctive question terms matched against
// titles/summaries/AI summaries AND the record's archive label + agency —
// a programme name like PURSUE appears only in the archives table's label
// ("War.gov · PURSUE"), never in a record's own text, so title-only matching
// can never surface it. Ranked by how many terms hit, capped, then the
// normal rerank + LLM path judges relevance.
//
// When a term is one of the site glossary's entries (PURSUE, AAWSAP, …), its
// definition — the only place the site actually defines the term — is
// attached to the top chunk, labelled as glossary text, so the LLM has a
// source that answers "what is X" instead of a pile of the programme's files.
//
// Same trick, second static source: the /pursue explainer's sections
// (lib/pursue.ts) cover the questions ABOUT the archive — provenance, the
// tranche cadence/dates, resolved-vs-unresolved — which no record answers.
// Matched sections ride on the top chunk under their own source label; if
// no record text matches at all, the fallback below still grounds the
// answer in real records (the glossary term's archive, else PURSUE's).
const ASK_STOPWORDS = new Set(
  "what is the a an of and or to in on for with as by at from that this these those it its be are was were who which whose whom how why when where do does did can could should would will shall there their them they we you your our ours his her him she he i me my mine our the this that these those am is are was were be been being have has had having do does did doing will would shall should may might must can could".split(" ")
);
const escLike = (s: string) => s.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
type KwRow = { record_id: string; title: string; summary: string; archive_label: string | null; agency: string | null };
// The one changing fact of the "tranches" section, from D1. "" when D1 can't say.
async function latestTranche(env: Env): Promise<string> {
  const r = (await wargovReleases(env).catch(() => [])).at(-1);
  return r ? ` The latest tranche is Release ${pad2(r.no)}, released on ${longDate(r.date)}.` : "";
}
async function keywordChunks(env: Env, q: string): Promise<{ record_id: string; page: number; text: string }[]> {
  const seen = new Set<string>();
  const kws = ((q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (w) => w.length >= 3 && !ASK_STOPWORDS.has(w) && !seen.has(w) && seen.add(w)
  )).slice(0, 6);
  if (!kws.length) return [];
  const defs = glossaryMatches(glossaryEntries(GLOSSARY_HTML), kws);
  const sections = explainerMatches(PURSUE_SECTIONS, kws);
  const latest = sections.some((s) => s.id === "tranches") ? await latestTranche(env) : "";
  const hay =
    "lower(r.title || ' ' || coalesce(r.summary,'') || ' ' || coalesce(t.ai_summary,'') || ' ' || coalesce(a.label,'') || ' ' || coalesce(r.agency_full, r.agency, ''))";
  const ors = kws.map(() => `(${hay} LIKE ? ESCAPE '\\')`).join(" OR ");
  const rows = await env.DB.prepare(
    `SELECT r.id record_id, r.title title,
       coalesce(t.ai_summary, r.summary, '') summary,
       a.label archive_label, coalesce(r.agency_full, r.agency) agency
     FROM records r LEFT JOIN record_text t ON t.record_id = r.id
     LEFT JOIN archives a ON a.id = r.archive
     WHERE r.status='live' AND (${ors}) LIMIT 24`
  )
    .bind(...kws.map((k) => `%${escLike(k)}%`))
    .all<KwRow>();
  const hits = rows.results
    .map((r) => {
      const h = `${r.title} ${r.summary} ${r.archive_label ?? ""} ${r.agency ?? ""}`.toLowerCase();
      return { r, n: kws.filter((k) => h.includes(k)).length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 12);
  let picked: KwRow[] = hits.map((x) => x.r);
  if (!picked.length && (defs.length || sections.length)) {
    // No record text matches, but a static source answers the question (the
    // glossary defines the term / the explainer covers the topic): ground
    // the answer in the term's own archive/agency records (newest first) —
    // for explainer topics that's PURSUE's wargov archive — so there is a
    // real, citable source for the static text.
    const term = `%${escLike((defs[0]?.term ?? "pursue").toLowerCase())}%`;
    const reps = await env.DB.prepare(
      `SELECT r.id record_id, r.title title,
         coalesce(t.ai_summary, r.summary, '') summary,
         a.label archive_label, coalesce(r.agency_full, r.agency) agency
       FROM records r LEFT JOIN record_text t ON t.record_id = r.id
       LEFT JOIN archives a ON a.id = r.archive
       WHERE r.status='live' AND (lower(coalesce(a.label,'')) LIKE ? ESCAPE '\\' OR lower(coalesce(r.agency_full, r.agency, '')) LIKE ? ESCAPE '\\')
       ORDER BY r.doc_date DESC LIMIT 3`
    )
      .bind(term, term)
      .all<KwRow>();
    picked = reps.results;
  }
  // Static grounding rides on the top chunk only, each source under its own
  // label, so the LLM can attribute provenance/definition claims properly.
  const grounding = [
    ...(defs.length ? [`Site glossary: ${defs.map((d) => `${d.term} — ${d.text}`).join(" ")}`] : []),
    ...(sections.length ? [`Site explainer (source: war.gov/UFO): ${sections.map((s) => s.text + (s.id === "tranches" ? latest : "")).join(" ")}`] : []),
  ].join("\n");
  return picked.map((r, i) => ({
    record_id: r.record_id,
    page: 0,
    // Same "<title> — AI summary" head the indexer uses, so aiSourceOf labels
    // it (it reads the first line only). Grounding sits directly under the
    // head, BEFORE the summary body: appended at the end of a 1,500-char
    // summary it was easy for the LLM to miss (2026-10-27 live verify).
    text: `${r.title} — AI summary\n` + (i === 0 && grounding ? `${grounding}\n` : "") + r.summary.slice(0, 1500),
  }));
}

// Pool in reranker order; any reranker failure keeps the vector order.
async function rerank<T extends { text: string }>(env: Env, q: string, pool: T[], spend?: (model: string, neurons: number) => Promise<unknown>): Promise<T[]> {
  try {
    const out = (await env.AI.run(ASK_RERANK_MODEL as any, { query: q, contexts: pool.map((c) => ({ text: c.text })) } as any)) as {
      response?: { id: number; score: number }[];
    };
    await spend?.(ASK_RERANK_MODEL, usageNeurons(out));
    const ranked = (out.response ?? []).toSorted((a, b) => b.score - a.score).map((r) => pool[r.id]).filter(Boolean);
    return ranked.length === pool.length ? ranked : pool;
  } catch (e) {
    console.error("ask rerank failed", e);
    return pool;
  }
}

// GET /api/ask/recent — questions their askers chose to share, newest first,
// one entry per distinct question. Free: no AI, no rate row.
export async function recentAsks(_req: Request, env: Env) {
  if (env.FEATURE_ASK !== "on" && env.FEATURE_ASK !== "hidden") return error(503, RESTING);
  // One entry per question, newest share first, pointing at the question's
  // canonical row: the earliest public row with a stored answer (else the newest).
  const rows = await env.DB.prepare(
    `SELECT a.id, a.question, a.sources, a.created_at asked_at, a.answer IS NOT NULL has_answer
     FROM (SELECT max(id) last, COALESCE(min(CASE WHEN answer IS NOT NULL THEN id END), max(id)) pick
           FROM ask_log WHERE public=1 GROUP BY lower(question)) g
     JOIN ask_log a ON a.id = g.pick
     ORDER BY g.last DESC LIMIT 20`
  ).all<{ id: number; question: string; sources: number; asked_at: string; has_answer: number }>();
  return json({
    recent: rows.results.map(({ has_answer, ...r }) => ({ ...r, url: has_answer ? askHref(r.id, r.question) : null })),
  });
}

export type SharedAskSource = { n: number; record_id: string; title: string; page: number; kind: string; thumb: string | null; ai?: "summary" | "moments" };
export type SharedAsk = { id: number; question: string; answer: string; sources: SharedAskSource[]; model?: AskPick; asked_at: string; url: string };

// A shared answer exactly as frozen in ask_log (Spec 8 §1.5). Private rows, rows
// from before answers were stored, and unreadable JSON are all "not found".
export async function loadSharedAsk(env: Env, id: number | null): Promise<SharedAsk | null> {
  if (!id) return null;
  const row = await env.DB.prepare("SELECT id, question, answer, created_at FROM ask_log WHERE id=? AND public=1 AND answer IS NOT NULL")
    .bind(id)
    .first<{ id: number; question: string; answer: string; created_at: string }>();
  if (!row) return null;
  try {
    const a = JSON.parse(row.answer);
    if (typeof a?.answer !== "string" || !Array.isArray(a.sources)) return null;
    return { id: row.id, question: row.question, answer: await answerInScriptOf(row.question, a.answer), sources: a.sources, ...(a.model && { model: a.model }), asked_at: row.created_at, url: askHref(row.id, row.question) };
  } catch {
    return null;
  }
}

// GET /api/asks/:id — free (no AI, no rate row) and not behind FEATURE_ASK:
// indexed pages must not vanish when new asks are paused.
export async function getSharedAsk(req: Request, env: Env, params: Record<string, string>) {
  const a = await loadSharedAsk(env, askIdOf(params.id));
  if (!a) return error(404, "not found");
  return json({ ...a, sources: await withHubs(env, req, a.sources) }, { headers: { "cache-control": "public, max-age=300" } });
}
