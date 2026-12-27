// Ask page end to end in the browser half: the picker's choice is what the request carries.
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASK_PROVIDERS, DEFAULT_PICK } from "../../../worker/lib/askModels";
import { ASK_AI_KEY, pickAskModel, setAskKey } from "../lib/askAi";
import { renderAppAt } from "./util";

const FREE = ASK_PROVIDERS[0].models[1].id;
const KEY = "sk-visitor-0123456789";
let asks: { method: string; url: string; body: any }[] = [];
let answer: (body: any) => Response;

beforeEach(() => {
  asks = [];
  answer = (b) => Response.json({ answer: `by ${b?.ai?.model ?? "default"} [1]`, sources: [], cached: false, model: b?.ai && { provider: b.ai.provider, model: b.ai.model } });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (/^\/api\/ask(\?|$)/.test(url)) {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      asks.push({ method: init?.method ?? "GET", url, body });
      return answer(body);
    }
    if (url === "/api/bootstrap") return Response.json({ archives: [], boards: [], stats: {}, ticker: [], sightings: [], cases: [], features: { ask: true } });
    return Response.json({ hubs: [], recent: [], records: [], results: [] });
  });
  act(() => {
    pickAskModel(DEFAULT_PICK.provider);
    for (const p of ASK_PROVIDERS) setAskKey(p.id, "");
  });
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const open = () => renderAppAt("/ask?q=what%20did%20radar%20see");
const text = (re: RegExp) => screen.findByText((_, el) => el?.tagName === "P" && re.test(el.textContent ?? ""), {}, { timeout: 5000 });

describe("Ask with a picked AI model", () => {
  it("asks the default by GET, then the picked model by POST, and shows who answered", async () => {
    open();
    await text(/^by default/);
    expect(asks).toEqual([{ method: "GET", url: "/api/ask?q=what%20did%20radar%20see", body: undefined }]);
    act(() => pickAskModel("workers-ai", FREE));
    await text(/^by @cf\/openai/);
    expect(asks[1]).toEqual({ method: "POST", url: "/api/ask", body: { q: "what did radar see", ai: { provider: "workers-ai", model: FREE } } });
    await text(/AI answer by GPT-OSS 120B/);
  });

  it("the provider menu on the page is what changes the pick", async () => {
    open();
    await text(/^by default/);
    const provider = screen.getByRole("combobox", { name: /AI provider/ });
    fireEvent.click(provider);
    fireEvent.click(await screen.findByRole("option", { name: /Groq/ }));
    expect(await screen.findByText(/Add your Groq API key above/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(ASK_AI_KEY)!).provider).toBe("groq");
  });

  it("a provider that needs a key asks nothing until it has one, then sends it in the body only", async () => {
    act(() => pickAskModel("openai"));
    open();
    fireEvent.change(await screen.findByLabelText("OpenAI API key"), { target: { value: KEY } });
    expect(asks).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    await text(/^by gpt-6-luna/);
    expect(asks).toHaveLength(1);
    expect(asks[0].body.ai).toEqual({ provider: "openai", model: "gpt-6-luna", apiKey: KEY });
    expect(asks[0].url).not.toContain(KEY);
  });

  it("another provider never gets this provider's key", async () => {
    act(() => { setAskKey("openai", KEY); pickAskModel("groq"); });
    open();
    await screen.findByLabelText("Groq API key");
    expect(asks).toEqual([]);
  });

  it("a rejected key says so, and a new key asks again", async () => {
    answer = () => Response.json({ error: "OpenAI rejected your API key" }, { status: 502 });
    act(() => { pickAskModel("openai"); setAskKey("openai", "sk-wrong-key"); });
    open();
    expect(await screen.findByText("OpenAI rejected your API key")).toBeInTheDocument();
    act(() => setAskKey("openai", KEY));
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1].body.ai.apiKey).toBe(KEY);
  });
});
