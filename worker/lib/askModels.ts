// The AI models a visitor can pick for Ask and discussion starters. Pure data, no
// I/O: the web picker (web/src/components/AskModelPicker.tsx) and the worker
// (lib/askLlm.ts) read this one list. Only the model that WRITES the answer is a
// choice; the embed and rerank models are fixed (the vector index was built with
// that embed model, lib/ask.ts).
import { ASK_LLM_MODEL } from "./ask";

export const LLAMA = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export interface AskProvider {
  id: string;
  label: string;
  /** Where a visitor gets a key. Absent = the site's own binding, no key needed. */
  keyUrl?: string;
  models: { id: string; label: string }[];
}

// First provider + first model = the default.
export const ASK_PROVIDERS: AskProvider[] = [
  {
    id: "workers-ai",
    label: "Free models",
    models: [
      { id: ASK_LLM_MODEL, label: "Qwen 3.8 27B" },
      { id: "@cf/openai/gpt-oss-120b", label: "GPT-OSS 120B" },
      { id: LLAMA, label: "Llama 3.3 70B" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    models: [
      { id: "gpt-6-luna", label: "GPT-6 Luna" },
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    keyUrl: "https://platform.claude.com/settings/keys",
    models: [
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
      { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6" },
      { id: "claude-opus-5-6", label: "Claude Opus 5.6" },
    ],
  },
  {
    id: "gemini",
    label: "Google Gemini",
    keyUrl: "https://aistudio.google.com/apikey",
    models: [
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
      { id: "gemini-helium", label: "Gemini Helium" },
    ],
  },
  {
    id: "groq",
    label: "Groq",
    keyUrl: "https://console.groq.com/keys",
    models: [
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" },
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B" },
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    keyUrl: "https://openrouter.ai/settings/keys",
    models: [
      { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (free)" },
      { id: "~openai/gpt-luna-latest", label: "GPT Luna" },
      { id: "~anthropic/claude-sonnet-latest", label: "Claude Sonnet" },
      { id: "~google/gemini-flash-latest", label: "Gemini Flash" },
    ],
  },
];

/** What was picked. Never holds the key, so it is safe to cache, log and show. */
export interface AskPick {
  provider: string;
  model: string;
}

export const DEFAULT_PICK: AskPick = { provider: ASK_PROVIDERS[0].id, model: ASK_PROVIDERS[0].models[0].id };

export const isDefaultPick = (p: AskPick) => p.provider === DEFAULT_PICK.provider && p.model === DEFAULT_PICK.model;
export const providerOf = (id: string) => ASK_PROVIDERS.find((p) => p.id === id);
export const modelLabel = (p: AskPick) => providerOf(p.provider)?.models.find((m) => m.id === p.model)?.label ?? p.model;

/** A listed provider + model, or null. No model = that provider's first one. */
export function toPick(provider: unknown, model?: unknown): AskPick | null {
  const p = typeof provider === "string" ? providerOf(provider) : undefined;
  if (!p) return null;
  if (model === undefined || model === null || model === "") return { provider: p.id, model: p.models[0].id };
  const m = p.models.find((x) => x.id === model);
  return m ? { provider: p.id, model: m.id } : null;
}
