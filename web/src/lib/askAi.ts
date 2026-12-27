// Which AI model answers this visitor (Ask + discussion starter rewrites). Kept in
// this browser only: the key is sent with each request and never stored by the server
// (worker/lib/askLlm.ts). One key per provider, so a key never goes to another one.
import { useSyncExternalStore } from "react";
import { DEFAULT_PICK, isDefaultPick, providerOf, toPick, type AskPick } from "../../../worker/lib/askModels";

export const ASK_AI_KEY = "realufo.askAi.v1";

export interface AskAi extends AskPick {
  keys: Record<string, string>;
  /** Goes up when a key changes, so a failed answer is asked again. Never stored. */
  rev: number;
}

function read(): AskAi {
  try {
    const v = JSON.parse(localStorage.getItem(ASK_AI_KEY) ?? "null");
    const keys = Object.fromEntries(Object.entries(v?.keys ?? {}).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
    // A model we no longer list falls back to its provider's first one.
    return { ...(toPick(v?.provider, v?.model) ?? toPick(v?.provider) ?? DEFAULT_PICK), keys, rev: 0 };
  } catch {
    return { ...DEFAULT_PICK, keys: {}, rev: 0 };
  }
}

let current: AskAi | null = null;
const listeners = new Set<() => void>();
export const loadAskAi = () => (current ??= read());

function save(next: AskAi) {
  current = next;
  try {
    localStorage.setItem(ASK_AI_KEY, JSON.stringify({ provider: next.provider, model: next.model, keys: next.keys }));
  } catch {
    /* storage blocked: the pick lasts until the page closes */
  }
  listeners.forEach((l) => l());
}

export function pickAskModel(provider: string, model?: string) {
  const pick = toPick(provider, model);
  if (pick) save({ ...loadAskAi(), ...pick });
}

/** An empty key removes it. */
export function setAskKey(provider: string, key: string) {
  const s = loadAskAi();
  const { [provider]: _old, ...rest } = s.keys;
  save({ ...s, keys: key.trim() ? { ...rest, [provider]: key.trim() } : rest, rev: s.rev + 1 });
}

export const needsAskKey = (s: AskAi) => !!providerOf(s.provider)?.keyUrl && !s.keys[s.provider];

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
