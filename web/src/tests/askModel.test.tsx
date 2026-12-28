// Ask page end to end in the browser half: the picker's choice is what the request carries.
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASK_PROVIDERS, DEFAULT_PICK } from "../../../worker/lib/askModels";
import { ASK_AI_KEY, pickAskModel, setAskKey } from "../lib/askAi";
import { renderAppAt } from "./util";

const FREE = "@cf/openai/gpt-oss-120b";
const MODEL = "vendor/chat-1";
const KEY = "sk-visitor-0123456789";
let asks: { method: string; url: string; body: any }[] = [];
let answer: (body: any) => Response;
let lists: any[] = [];
let list: (body: any) => Response | Promise<Response>;
const offer = (...ids: string[]) => () => Response.json({ models: ids.map((id) => ({ id, label: id.split("/").pop() })) });

beforeEach(() => {
  asks = [];
  lists = [];
  list = (b) => (b.provider === "workers-ai" ? offer(DEFAULT_PICK.model, FREE) : offer(MODEL, "vendor/chat-2"))();
  answer = (b) => Response.json({ answer: `by ${b?.ai?.model ?? "default"} [1]`, sources: [], cached: false, model: b?.ai && { provider: b.ai.provider, model: b.ai.model } });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (/^\/api\/ask(\?|$)/.test(url)) {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      asks.push({ method: init?.method ?? "GET", url, body });
      return answer(body);
    }
    if (url === "/api/ask/models") {
      lists.push(JSON.parse(String(init!.body)));
      return list(lists.at(-1));
    }
    if (url === "/api/bootstrap") return Response.json({ archives: [], boards: [], stats: {}, ticker: [], sightings: [], cases: [], features: { ask: true } });
    return Response.json({ hubs: [], recent: [], records: [], results: [] });
  });
  act(() => {
    for (const p of ASK_PROVIDERS) setAskKey(p.id, "");
    pickAskModel(DEFAULT_PICK.provider, DEFAULT_PICK.model);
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
    await text(/AI answer by gpt-oss-120b/);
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
    act(() => pickAskModel("openai", MODEL));
    open();
    fireEvent.change(await screen.findByLabelText("OpenAI API key"), { target: { value: KEY } });
    expect(asks).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    await text(/^by vendor\/chat-1/);
    expect(asks).toHaveLength(1);
    expect(asks[0].body.ai).toEqual({ provider: "openai", model: MODEL, apiKey: KEY });
    expect(asks[0].url).not.toContain(KEY);
  });

  it("another provider never gets this provider's key", async () => {
    act(() => { setAskKey("openai", KEY); pickAskModel("groq"); });
    open();
    await screen.findByLabelText("Groq API key");
    expect(asks).toEqual([]);
  });

  it("a rejected key says so, and a new key asks again", async () => {
    answer = () => Response.json({ error: "OpenAI: Incorrect API key provided: [key]. (HTTP 401)" }, { status: 502 });
    act(() => { pickAskModel("openai", MODEL); setAskKey("openai", "sk-wrong-key"); });
    open();
    expect(await screen.findByText("OpenAI: Incorrect API key provided: [key]. (HTTP 401)")).toBeInTheDocument();
    act(() => setAskKey("openai", KEY));
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1].body.ai.apiKey).toBe(KEY);
  });

  const options = async () => {
    fireEvent.click(await screen.findByRole("combobox", { name: /^Model/ }));
    return (await screen.findAllByRole("option")).map((o) => o.textContent);
  };

  it("the menu is what the provider lists today, not a list in our code", async () => {
    list = offer(DEFAULT_PICK.model, "@cf/new/tomorrow");
    open();
    await waitFor(() => expect(screen.getByRole("combobox", { name: /^Model/ })).not.toHaveAttribute("aria-busy"));
    expect(await options()).toEqual(["qwen3.8-27b", "tomorrow"]);
    fireEvent.click(screen.getByRole("option", { name: "tomorrow" }));
    await text(/^by @cf\/new\/tomorrow/);
    expect(lists).toEqual([{ provider: "workers-ai" }]);
  });

  it("while the list loads the menu is busy and keeps the current model's name", async () => {
    let done!: (r: Response) => void;
    list = () => new Promise((r) => (done = r));
    open();
    const menu = await screen.findByRole("combobox", { name: /^Model/ });
    expect(menu).toHaveAttribute("aria-busy", "true");
    expect(menu).toHaveTextContent("qwen3.8-27b");
    await waitFor(() => expect(lists).toHaveLength(1));
    await act(async () => done(offer(DEFAULT_PICK.model)()));
    await waitFor(() => expect(menu).not.toHaveAttribute("aria-busy"));
  });

  it("a failed list shows the provider's own words and can be tried again", async () => {
    list = () => Response.json({ error: "Groq: Invalid API Key [key] (HTTP 401)" }, { status: 502 });
    act(() => { setAskKey("groq", KEY); pickAskModel("groq"); });
    open();
    expect(await screen.findByText(/Groq: Invalid API Key \[key\] \(HTTP 401\)/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(KEY);
    list = offer(MODEL);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByText(/Invalid API Key/)).toBeNull());
    expect(await options()).toEqual(["chat-1"]);
  });

  it("never picks a model on the visitor's bill: it asks for one, then remembers it per provider", async () => {
    act(() => { setAskKey("groq", KEY); pickAskModel("groq"); });
    open();
    expect(await screen.findByText(/Choose a Groq model above/)).toBeInTheDocument();
    expect(asks).toEqual([]);
    act(() => pickAskModel("groq", MODEL));
    await text(/^by vendor\/chat-1/);
    act(() => pickAskModel("workers-ai"));
    act(() => pickAskModel("groq"));
    expect(JSON.parse(localStorage.getItem(ASK_AI_KEY)!)).toMatchObject({ provider: "groq", model: MODEL });
  });

  it("says so when the saved model is no longer offered", async () => {
    act(() => { setAskKey("groq", KEY); pickAskModel("groq", "vendor/retired-1"); });
    open();
    expect(await screen.findByText(/Groq no longer offers retired-1/)).toBeInTheDocument();
  });
});
