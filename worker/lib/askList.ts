// The live model list of one provider (conv-697). The provider is asked each time, so a
// model it adds or retires shows at once; when it cannot be read, the visitor gets the
// provider's own words, never a built-in list and never their key.
import { listModels, ModelListError, redactKey, type ProviderModel } from "@dawn-studio/ai-cache";
import { providerOf, type AskModel } from "./askModels";

/** A problem with the picked provider; the message is safe to show. */
export class ProviderError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

/** US$ per million tokens. */
export interface TokenRate {
  input: number;
  output: number;
}
// The catalog's top prices on 2026-12-28. A floor: a catalog that stops naming prices must not make calls free.
const TOP_RATE_FLOOR: TokenRate = { input: 1.4, output: 4.881 };
const CATALOG_TTL_SEC = 600;

/** Cut the visitor's key out of a provider's text, also when the provider masked its middle ("sk-ab****yz"). */
export const withoutKey = (text: string, apiKey?: string) => redactKey(text, apiKey).replace(/[^\s"'(:]*\*{3,}[^\s"').,]*/g, "[key]");

export const providerName = (id: string) => (id === "workers-ai" ? "Cloudflare Workers AI" : (providerOf(id)?.label ?? id));

/** The highest input and output price in Cloudflare's catalog. */
export function topRate(catalog: string): TokenRate {
  const top = { ...TOP_RATE_FLOOR };
  try {
    for (const m of (JSON.parse(catalog) as { models: { properties?: { property_id?: string; value?: unknown }[] }[] }).models)
      for (const p of m.properties ?? []) {
        if (p.property_id !== "price" || !Array.isArray(p.value)) continue;
        for (const { unit, price } of p.value as { unit?: unknown; price?: unknown }[]) {
          const side = /^per M (input|output) tokens$/.exec(String(unit))?.[1] as keyof TokenRate | undefined;
          if (side && typeof price === "number") top[side] = Math.max(top[side], price);
        }
      }
  } catch {
    // not the catalog we know: the floor stands
  }
  return top;
}

/** @throws ProviderError with the provider's own words. */
export async function liveModels(provider: string, apiKey?: string): Promise<{ models: ProviderModel[]; topRate?: TokenRate }> {
  const own = provider === "workers-ai";
  let catalog = "";
  try {
    const models = await listModels(provider, {
      apiKey,
      fetch: async (url, init) => {
        // Cloudflare's catalog is public and the same for everyone, so the edge keeps a good answer for
        // 10 minutes. A list read with a visitor's key is never kept.
        const res = await fetch(url, own ? { ...init, cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": CATALOG_TTL_SEC, "300-599": 0 } } } : init);
        if (own && res.ok) catalog = await res.clone().text();
        return res;
      },
    });
    return own ? { models, topRate: topRate(catalog) } : { models };
  } catch (e) {
    const why = e instanceof ModelListError ? e.message : String((e as Error)?.message ?? e);
    throw new ProviderError(`${providerName(provider)}: ${withoutKey(why, apiKey)}`);
  }
}

export const toAskModel = (m: ProviderModel): AskModel => ({ id: m.id, label: m.name.replace(/^models\//, ""), ...(m.free && { free: true }) });
