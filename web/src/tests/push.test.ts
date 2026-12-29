import { describe, it, expect, vi, beforeEach } from "vitest";
import { disablePush, enablePush, resyncPush } from "../lib/push";
import { api } from "../api/client";

vi.mock("../api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../lib/install", () => ({ isIos: () => false, isStandalone: () => false }));

const calls: string[] = [];
let permission: NotificationPermission;
let existing: { endpoint: string; toJSON: () => unknown } | null;
const subscribe = vi.fn(async () => ({ endpoint: "new", toJSON: () => ({ endpoint: "new" }) }));
const pushManager = { getSubscription: async () => existing, subscribe };

beforeEach(() => {
  calls.length = 0;
  existing = null;
  subscribe.mockClear();
  vi.mocked(api.post).mockReset().mockResolvedValue({});
  vi.mocked(api.get).mockReset().mockResolvedValue({ publicKey: "AQAB" });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    get permission() {
      return permission;
    },
    requestPermission: async () => {
      calls.push("requestPermission");
      return permission === "default" ? "granted" : permission;
    },
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => {
        calls.push("getRegistration");
        return { pushManager };
      },
      ready: Promise.resolve({ pushManager }),
    },
  });
});

describe("enablePush", () => {
  it("asks for permission before any other await (iOS drops the tap gesture across awaits)", async () => {
    permission = "default";
    expect(await enablePush()).toBe("ok");
    expect(calls[0]).toBe("requestPermission");
    expect(subscribe).toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith("/api/push/subscribe", { subscription: { endpoint: "new" } });
  });

  it("denied → 'denied' without subscribing", async () => {
    permission = "denied";
    expect(await enablePush()).toBe("denied");
    expect(subscribe).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("existing subscription is re-saved", async () => {
    permission = "granted";
    existing = { endpoint: "old", toJSON: () => ({ endpoint: "old" }) };
    expect(await enablePush()).toBe("ok");
    expect(subscribe).not.toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith("/api/push/subscribe", { subscription: { endpoint: "old" } });
  });
});

describe("disablePush", () => {
  const sub = () => ({ endpoint: "old", toJSON: () => ({ endpoint: "old" }), unsubscribe: vi.fn(async () => true) });

  it("tells the server, then drops the browser subscription", async () => {
    const s = (existing = sub());
    await disablePush();
    expect(api.post).toHaveBeenCalledWith("/api/push/unsubscribe", { endpoint: "old" });
    expect(s.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("still drops the browser subscription when the server cannot be reached", async () => {
    const s = (existing = sub());
    vi.mocked(api.post).mockRejectedValue(new TypeError("offline"));
    await disablePush();
    expect(s.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("resyncPush", () => {
  beforeEach(() => localStorage.clear());

  it("re-posts the subscription once a day", async () => {
    existing = { endpoint: "old", toJSON: () => ({ endpoint: "old" }) };
    await resyncPush();
    await resyncPush();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("tries again on the next start after a failure", async () => {
    existing = { endpoint: "old", toJSON: () => ({ endpoint: "old" }) };
    vi.mocked(api.post).mockRejectedValueOnce(new TypeError("offline"));
    await resyncPush();
    await resyncPush();
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it("does nothing without a subscription", async () => {
    await resyncPush();
    expect(api.post).not.toHaveBeenCalled();
    expect(localStorage.getItem("pushSync")).toBeNull();
  });
});
