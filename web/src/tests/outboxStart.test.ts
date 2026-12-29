// startOutbox: the triggers that send posts written offline (app start, back online, tab visible).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { enqueue, startOutbox } from "../lib/outbox";

const items = () => JSON.parse(localStorage.getItem("outbox") ?? "[]");
const settle = () => new Promise((r) => setTimeout(r, 0));
const offline = async () => { throw new TypeError("offline"); };
// startOutbox adds listeners for the life of the page: remove them so tests stay apart.
let undo: (() => void)[] = [];
beforeEach(() => {
  localStorage.clear();
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target) as (t: string, l: EventListener) => void;
    vi.spyOn(target, "addEventListener").mockImplementation(((t: string, l: EventListener) => {
      add(t, l);
      undo.push(() => target.removeEventListener(t, l));
    }) as never);
  }
});
afterEach(() => {
  undo.forEach((f) => f());
  undo = [];
  vi.restoreAllMocks();
});

describe("startOutbox", () => {
  it("sends what an earlier visit left behind as soon as the app starts, then refreshes", async () => {
    enqueue("/api/votes", { n: 1 });
    const send = vi.fn(async () => new Response("{}"));
    const onSent = vi.fn();
    startOutbox(send, onSent);
    await settle();
    expect(send).toHaveBeenCalledWith("/api/votes", { n: 1 });
    expect(items()).toEqual([]);
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it("tries again when the browser comes back online", async () => {
    enqueue("/api/votes", { n: 1 });
    const send = vi.fn<() => Promise<Response>>(offline);
    startOutbox(send, () => {});
    await settle();
    expect(items()).toHaveLength(1);
    send.mockResolvedValue(new Response("{}"));
    window.dispatchEvent(new Event("online"));
    await settle();
    expect(items()).toEqual([]);
  });

  it("tries again when the tab becomes visible, not when it is hidden", async () => {
    enqueue("/api/votes", { n: 1 });
    const send = vi.fn<() => Promise<Response>>(offline);
    startOutbox(send, () => {});
    await settle();
    send.mockResolvedValue(new Response("{}"));
    const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(items()).toHaveLength(1);
    state.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(items()).toEqual([]);
  });

  it("does not refresh when every waiting post was refused", async () => {
    enqueue("/api/votes", { n: 1 });
    const onSent = vi.fn();
    startOutbox(async () => new Response("{}", { status: 404 }), onSent);
    await settle();
    expect(items()).toEqual([]);
    expect(onSent).not.toHaveBeenCalled();
  });
});
