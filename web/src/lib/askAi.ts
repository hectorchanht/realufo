// Which AI model answers this visitor (Ask + discussion starter rewrites). Kept in
// this browser only: the key is sent with each request and never stored by the server
// (worker/lib/askLlm.ts). One key per provider, so a key never goes to another one.
import { useSyncExternalStore } from "react";
import { DEFAULT_PICK, isDefaultPick, isModelId, providerOf, type AskPick } from "../../../worker/lib/askModels";

export const ASK_AI_KEY = "realufo.askAi.v1";

/** `model` is "" until the visitor chose one: a model on their own bill is never chosen for them. */
export interface AskAi extends AskPick {
  /** The model last chosen at each provider, so switching back keeps it. */
  models: Record<string, string>;
  keys: Record<string, string>;
  /** Goes up when a key changes, so a failed answer is asked again. Never stored. */
  rev: number;
}

const modelAt = (provider: string, models: Record<string, string>) =>
  models[provider] ?? (provider === DEFAULT_PICK.provider ? DEFAULT_PICK.model : "");

function read(): AskAi {
  try {
    const v = JSON.parse(localStorage.getItem(ASK_AI_KEY) ?? "null");
    const strings = (o: unknown) => Object.fromEntries(Object.entries(o ?? {}).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
    const provider = providerOf(v?.provider)?.id ?? DEFAULT_PICK.provider;
    const models = strings(v?.models);
    if (isModelId(v?.model) && provider === v?.provider) models[provider] = v.model;
    return { provider, model: modelAt(provider, models), models, keys: strings(v?.keys), rev: 0 };
  } catch {
    return { ...DEFAULT_PICK, models: {}, keys: {}, rev: 0 };
  }
}

let current: AskAi | null = null;
const listeners = new Set<() => void>();
export const loadAskAi = () => (current ??= read());

function save(next: AskAi) {
  current = next;
  try {
    localStorage.setItem(ASK_AI_KEY, JSON.stringify({ provider: next.provider, model: next.model, models: next.models, keys: next.keys }));
  } catch {
    /* storage blocked: the pick lasts until the page closes */
  }
  listeners.forEach((l) => l());
}

export function pickAskModel(provider: string, model?: string) {
  if (!providerOf(provider)) return;
  const s = loadAskAi();
  const models = model ? { ...s.models, [provider]: model } : s.models;
  save({ ...s, provider, model: modelAt(provider, models), models });
}

/** An empty key removes it. */
export function setAskKey(provider: string, key: string) {
  const s = loadAskAi();
  const { [provider]: _old, ...rest } = s.keys;
  save({ ...s, keys: key.trim() ? { ...rest, [provider]: key.trim() } : rest, rev: s.rev + 1 });
}

export const needsAskKey = (s: AskAi) => !!providerOf(s.provider)?.keyUrl && !s.keys[s.provider];

/** Nothing can run until this is false. */
export const askNotReady = (s: AskAi) => needsAskKey(s) || !s.model;

/** The `ai` field of a request; undefined = the site's default model. */
export function askAiBody(s: AskAi): (AskPick & { apiKey?: string }) | undefined {
  if (isDefaultPick(s)) return undefined;
  const apiKey = providerOf(s.provider)?.keyUrl ? s.keys[s.provider] : undefined;
  return { provider: s.provider, model: s.model, ...(apiKey && { apiKey }) };
}

function subscribe(l: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== ASK_AI_KEY && e.key !== null) return; // changed in another tab
    current = { ...read(), rev: loadAskAi().rev + 1 };
    l();
  };
  listeners.add(l);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
}

export const useAskAi = () => useSyncExternalStore(subscribe, loadAskAi);
