// The AI providers a visitor can pick for Ask and discussion starters. Pure data, no
// I/O: the web picker (web/src/components/AskModelPicker.tsx) and the worker
// (lib/askLlm.ts) read this one list. A provider's MODELS are never listed here: they
// come live from the provider (lib/askList.ts, conv-697). Only the model that WRITES the
// answer is a choice; the embed and rerank models are fixed (the vector index was built
// with that embed model, lib/ask.ts).
import { ASK_LLM_MODEL } from "./ask";

export interface AskProvider {
  id: string;
  label: string;
  /** Where a visitor gets a key. Absent = the site's own binding, no key needed. */
  keyUrl?: string;
}

export const ASK_PROVIDERS: AskProvider[] = [
  { id: "workers-ai", label: "Free models" },
  { id: "openai", label: "OpenAI", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "anthropic", label: "Anthropic", keyUrl: "https://platform.claude.com/settings/keys" },
  { id: "gemini", label: "Google Gemini", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "groq", label: "Groq", keyUrl: "https://console.groq.com/keys" },
  { id: "openrouter", label: "OpenRouter", keyUrl: "https://openrouter.ai/settings/keys" },
];

/** What was picked. Never holds the key, so it is safe to cache, log and show. */
export interface AskPick {
  provider: string;
  model: string;
}

/** One entry of POST /api/ask/models. */
export interface AskModel {
  id: string;
  label: string;
  free?: boolean;
}

export const DEFAULT_PICK: AskPick = { provider: ASK_PROVIDERS[0].id, model: ASK_LLM_MODEL };

export const isDefaultPick = (p: AskPick) => p.provider === DEFAULT_PICK.provider && p.model === DEFAULT_PICK.model;
export const providerOf = (id: unknown) => ASK_PROVIDERS.find((p) => p.id === id);
/** "@cf/vendor/some-model" → "some-model". */
export const modelLabel = (p: AskPick) => p.model.split("/").pop() || p.model;

/** Text that can be a model id. No "|" or space: it leads the answer's cache key (routes/ask.ts). */
export const isModelId = (v: unknown): v is string => typeof v === "string" && /^[~@\w][\w.:/@~+-]{0,199}$/.test(v);
