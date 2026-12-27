// Runs the provider the visitor picked (lib/askModels.ts) for Ask and discussion
// starters. The visitor's key arrives in a POST body and lives in this request only:
// never in a URL or a header of ours (Workers Logs record both), never in a cache
// key, a log line, D1 or an error message.
import type { Env } from "../env";
import { ASK_LLM_MODEL, answerText } from "./ask";
import { DEFAULT_PICK, LLAMA, providerOf, toPick, type AskPick } from "./askModels";

export type AskAi = AskPick & { apiKey?: string };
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

/** A problem with the visitor's own provider; the message is safe to show. */
export class ProviderError extends Error {}

/** `ai` from a request body → what to run, or the reason it cannot. No `ai` = the default. */
export function parseAi(raw: unknown): AskAi | string {
  if (raw === undefined || raw === null) return DEFAULT_PICK;
  if (typeof raw !== "object") return "ai must be an object";
  const { provider, model, apiKey } = raw as Record<string, unknown>;
  const pick = toPick(provider, model);
  if (!pick) return "unknown AI provider or model";
  const p = providerOf(pick.provider)!;
  if (!p.keyUrl) return pick;
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) return `${p.label} needs your API key`;
  if (!/^[\x21-\x7e]{8,400}$/.test(key)) return `that does not look like a ${p.label} API key`;
  return { ...pick, apiKey: key };
}

/** The model's text, plus its raw output for the spend record (Workers AI only). */
export async function runLlm(env: Env, ai: AskAi, messages: Message[], opts: { maxTokens: number; temperature: number }): Promise<{ text: string; raw: unknown }> {
  const endpoint = ENDPOINTS[ai.provider];
  if (!endpoint) {
    const qwen = ai.model === ASK_LLM_MODEL;
    const own = qwen
      ? { max_tokens: opts.maxTokens, chat_template_kwargs: { enable_thinking: false } }
      : ai.model === LLAMA
        ? { max_tokens: opts.maxTokens }
        : { max_completion_tokens: opts.maxTokens + REASONING_ROOM, reasoning_effort: "low" };
    const raw: unknown = await env.AI.run(ai.model as any, { messages, temperature: opts.temperature, ...own } as any);
    return { text: qwen ? answerText(raw) : contentText(raw), raw };
  }

  const name = providerOf(ai.provider)!.label;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ai.apiKey}` },
      // No temperature: current OpenAI and Anthropic models reject one.
      body: JSON.stringify({ model: ai.model, messages, max_completion_tokens: opts.maxTokens + REASONING_ROOM }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ProviderError(`${name} did not answer in time — try again or pick another model`);
  }
  // The provider's own error text is read but never passed on: it can quote part of the key.
  if (!res.ok) {
    // Gemini answers a bad key with 400, not 401.
    const badKey = res.status === 400 && /valid api key|api key not valid/i.test(await res.text().catch(() => ""));
    throw new ProviderError(
      badKey || res.status === 401 || res.status === 403
        ? `${name} rejected your API key`
        : res.status === 402 || res.status === 429
          ? `Your ${name} account is out of credit or over its limit`
          : `${name} could not run this model (error ${res.status}) — try another model`,
    );
  }
  const raw: unknown = await res.json().catch(() => null);
  const text = contentText(raw);
  if (!text) throw new ProviderError(`${name} sent back an empty answer — try again or pick another model`);
  return { text, raw };
}

// Final answer only. answerText() falls back to the reasoning field, a Qwen quirk;
// for any other model that would show its private notes as the answer.
function contentText(raw: unknown): string {
  const o = raw as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | null;
  const content = o?.choices?.[0]?.message?.content ?? o?.response;
  return typeof content === "string" ? answerText({ response: content.replace(/【(\d+)[^】]*】/g, "[$1]") }) : "";
}
