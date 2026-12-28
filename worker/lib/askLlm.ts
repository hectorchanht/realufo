// Runs the provider the visitor picked (lib/askModels.ts) for Ask and discussion
// starters. The visitor's key arrives in a POST body and lives in this request only:
// never in a URL or a header of ours (Workers Logs record both), never in a cache
// key, a log line, D1 or an error message.
import { providerErrorText } from "@dawn-studio/ai-cache";
import type { Env } from "../env";
import { ASK_LLM_MODEL, answerText } from "./ask";
import { liveModels, providerName, ProviderError, withoutKey, type TokenRate } from "./askList";
import { DEFAULT_PICK, isDefaultPick, isModelId, providerOf, type AskPick } from "./askModels";
import { NEURON_USD, usageNeurons } from "./eventMode";

export type AskAi = AskPick & { apiKey?: string };
/** A pick the provider lists now (checkPick), with what the list says about it. */
export type ReadyAi = AskAi & { reasoning?: boolean; topRate?: TokenRate };
type Message = { role: "system" | "user"; content: string };

// OpenAI-compatible chat endpoints. Fixed hosts: a visitor picks a provider, never a URL.
const ENDPOINTS: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/chat/completions",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};
const TIMEOUT_MS = 45_000;
// These models reason before they answer, and the reasoning counts toward the cap.
const REASONING_ROOM = 2000;

/**
 * `ai` from a request body → what to run, or the reason it cannot. No `ai` = the default.
 * Reads the shape only; before a paid call, checkPick asks the provider if it has the model.
 */
export function parseAi(raw: unknown): AskAi | string {
  if (raw === undefined || raw === null) return DEFAULT_PICK;
  if (typeof raw !== "object") return "ai must be an object";
  const { provider, model, apiKey } = raw as Record<string, unknown>;
  const p = providerOf(provider);
  if (!p) return "unknown AI provider";
  if (!p.keyUrl && (model === undefined || model === null || model === "")) return DEFAULT_PICK;
  if (!isModelId(model)) return `choose a ${p.label} model`;
  const pick = { provider: p.id, model };
  if (!p.keyUrl) return pick;
  const key = parseKey(p.label, apiKey);
  return typeof key === "string" ? key : { ...pick, ...key };
}

/** A visitor's key in a usable form, or the reason it is not. */
export function parseKey(label: string, raw: unknown): { apiKey: string } | string {
  const apiKey = typeof raw === "string" ? raw.trim() : "";
  if (!apiKey) return `${label} needs your API key`;
  return /^[\x21-\x7e]{8,400}$/.test(apiKey) ? { apiKey } : `that does not look like a ${label} API key`;
}

/** Only a model the provider lists now may run. The site's default needs no question. */
export async function checkPick(ai: AskAi): Promise<ReadyAi> {
  if (isDefaultPick(ai)) return ai;
  const { models, topRate } = await liveModels(ai.provider, ai.apiKey);
  const m = models.find((x) => x.id === ai.model);
  if (!m) throw new ProviderError(`${providerName(ai.provider)} does not list ${ai.model} now — choose another model`, 400);
  return { ...ai, reasoning: m.reasoning, topRate };
}

/** What a call on our binding cost. No cost reported = the highest catalog price, so no model is free to the budget. */
function callNeurons(raw: unknown, ai: ReadyAi, messages: Message[], cap: number): number {
  const reported = usageNeurons(raw);
  if (reported > 0 || !ai.topRate) return reported;
  const usage = (raw as { usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } } | null)?.usage;
  const count = (v: unknown, most: number) => (typeof v === "number" && v > 0 ? v : most);
  // No token count either: every character a token, and the whole cap written.
  const input = count(usage?.prompt_tokens, messages.reduce((n, m) => n + m.content.length, 0));
  const output = count(usage?.completion_tokens, cap);
  return (input * ai.topRate.input + output * ai.topRate.output) / 1e6 / NEURON_USD;
}

/** The model's text, plus what the call cost us in neurons (0 on the visitor's own key). */
export async function runLlm(env: Env, ai: ReadyAi, messages: Message[], opts: { maxTokens: number; temperature: number }): Promise<{ text: string; neurons: number }> {
  const endpoint = ENDPOINTS[ai.provider];
  const name = providerName(ai.provider);
  if (!endpoint) {
    const qwen = ai.model === ASK_LLM_MODEL;
    const cap = opts.maxTokens + (ai.reasoning ? REASONING_ROOM : 0);
    const own = qwen
      ? { max_tokens: cap, chat_template_kwargs: { enable_thinking: false } }
      : ai.reasoning
        ? { max_completion_tokens: cap, reasoning_effort: "low" }
        : { max_tokens: cap };
    let raw: unknown;
    try {
      raw = await env.AI.run(ai.model as any, { messages, temperature: opts.temperature, ...own } as any);
    } catch (e) {
      throw new ProviderError(`${name}: ${String((e as Error)?.message ?? e).slice(0, 300)}`);
    }
    return { text: qwen ? answerText(raw) : contentText(raw), neurons: callNeurons(raw, ai, messages, cap) };
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ai.apiKey}` },
      // No temperature: current OpenAI and Anthropic models reject one.
      body: JSON.stringify({ model: ai.model, messages, max_completion_tokens: opts.maxTokens + REASONING_ROOM }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const why = (e as Error)?.name === "TimeoutError" ? `no answer in ${TIMEOUT_MS / 1000} s` : String((e as Error)?.message ?? e);
    throw new ProviderError(`${name}: ${withoutKey(why, ai.apiKey)}`);
  }
  // The provider's own words, with every trace of the key cut out.
  if (!res.ok) throw new ProviderError(`${name}: ${withoutKey(providerErrorText(await res.text().catch(() => ""), res.status, ai.apiKey), ai.apiKey)}`);
  const raw: unknown = await res.json().catch(() => null);
  const text = contentText(raw);
  if (!text) throw new ProviderError(`${name} sent back an empty answer — try again or pick another model`);
  return { text, neurons: 0 };
}

// Final answer only. answerText() falls back to the reasoning field, a Qwen quirk;
// for any other model that would show its private notes as the answer.
function contentText(raw: unknown): string {
  const o = raw as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | null;
  const content = o?.choices?.[0]?.message?.content ?? o?.response;
  return typeof content === "string" ? answerText({ response: content.replace(/【(\d+)[^】]*】/g, "[$1]") }) : "";
}
