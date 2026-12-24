// Moderation wire mapping (api/queries): snake_case worker shapes → the
// camelCase screen types, and report/action payloads back to snake_case.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, act } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { fetchModQueue, postModAction, useReportPost } from "../api/queries";
import { api } from "../api/client";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), authed: { get: vi.fn(), post: vi.fn() } },
}));

beforeEach(() => {
  vi.mocked(api.post).mockReset().mockResolvedValue({ ok: true } as never);
  vi.mocked(api.authed.get).mockReset();
  vi.mocked(api.authed.post).mockReset().mockResolvedValue({ ok: true } as never);
});

describe("moderation wire mapping", () => {
  it("report posts {target_type, target_id, reason}", async () => {
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: qc }, children);
    const { result } = renderHook(() => useReportPost(), { wrapper });
    act(() => result.current.mutate({ targetType: "post", targetId: "p1", reason: "spam" }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.post).toHaveBeenCalledWith("/api/mod/report", {
      target_type: "post",
      target_id: "p1",
      reason: "spam",
    });
  });

  it("action posts the bearer token + {action, target_type, target_id}", async () => {
    await postModAction("tok", { action: "ban", targetType: "comment", targetId: "c1" });
    expect(api.authed.post).toHaveBeenCalledWith("/api/mod/action", "tok", {
      action: "ban",
      target_type: "comment",
      target_id: "c1",
    });
  });

  it("queue normalizes items/appeals/metrics from the worker shape", async () => {
    vi.mocked(api.authed.get).mockResolvedValue({
      items: [
        {
          target_type: "thread",
          id: "th9",
          body: "op body excerpt",
          actor_id: "actorhash",
          mod_state: "held",
          mod_reason: "possible doxxing",
          created_at: "2026-12-24 00:00:00",
          reports: 5,
          open_appeals: 1,
        },
      ],
      appeals: [{ id: "ap1", target_type: "thread", target_id: "th9", message: "public info", created_at: "2026-12-24 01:00:00" }],
      metrics: {
        by_state_reason: [{ mod_state: "held", reason: "possible doxxing", c: 1 }],
        reports: 5,
        open_appeals: 1,
        banned_actors: 0,
        ai_calls_today: 3,
        ai_daily_max: 500,
      },
    } as never);

    const res = await fetchModQueue("tok");
    expect(api.authed.get).toHaveBeenCalledWith("/api/mod/queue", "tok");
    expect(res.queue).toEqual([
      expect.objectContaining({
        targetType: "thread",
        targetId: "th9",
        state: "held",
        reason: "possible doxxing",
        evidence: "op body excerpt",
        reportCount: 5,
        openAppeals: 1,
        author: "actorhash",
        threadId: "th9",
      }),
    ]);
    expect(res.appeals).toEqual([
      expect.objectContaining({ targetType: "thread", targetId: "th9", message: "public info" }),
    ]);
    expect(res.metrics).toEqual({ reports: 5, open_appeals: 1, banned_actors: 0, ai_calls_today: 3, ai_daily_max: 500 });
    expect(res.byStateReason).toEqual([{ state: "held", reason: "possible doxxing", count: 1 }]);
  });
});
