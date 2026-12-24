// /mod queue screen: token in memory only, evidence list, actions.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ModQueue from "../screens/ModQueue";
import { ApiError } from "../api/client";

const fetchModQueue = vi.fn();
const postModAction = vi.fn();
vi.mock("../api/queries", () => ({
  fetchModQueue: (token: string) => fetchModQueue(token),
  postModAction: (token: string, vars: unknown) => postModAction(token, vars),
}));

// Normalized shape from api/queries fetchModQueue (wire is snake_case).
const queueData = {
  queue: [
    {
      targetType: "post",
      targetId: "post-9",
      state: "held",
      reason: "possible doxxing: home address",
      evidence: "he lives at 123 Example Street",
      reportCount: 17,
      openAppeals: 1,
      author: "actorhash123",
      threadId: "th1",
      no: 24420009,
      ago: "5m",
    },
    {
      targetType: "comment",
      targetId: "comment-3",
      state: "removed",
      reason: "spam link farm",
      evidence: "buy followers cheap",
    },
  ],
  appeals: [
    { id: "ap1", targetType: "post", targetId: "post-9", message: "that address is a public business", created_at: "2026-12-24 01:00:00" },
  ],
  metrics: { reports: 23, open_appeals: 1, banned_actors: 2 },
  byStateReason: [{ state: "held", reason: "possible doxxing: home address", count: 1 }],
};

function renderMod() {
  return render(
    <MemoryRouter initialEntries={["/mod"]}>
      <ModQueue />
    </MemoryRouter>,
  );
}

async function loadQueue() {
  fireEvent.change(screen.getByLabelText("Admin token"), { target: { value: "sekret-token" } });
  fireEvent.click(screen.getByRole("button", { name: "Load queue" }));
  await screen.findByText(/he lives at 123 Example Street/);
}

beforeEach(() => {
  fetchModQueue.mockReset();
  postModAction.mockReset();
  fetchModQueue.mockResolvedValue(queueData);
  postModAction.mockResolvedValue({ ok: true });
  localStorage.clear();
  sessionStorage.clear();
});

describe("ModQueue", () => {
  it("loads the queue with the entered token and never persists it", async () => {
    renderMod();
    await loadQueue();
    expect(fetchModQueue).toHaveBeenCalledWith("sekret-token");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).not.toContain("sekret-token");
  });

  it("lists held/removed items with evidence, reason, metrics and thread link", async () => {
    renderMod();
    await loadQueue();
    // state badges (the metrics strip also carries a "held" label)
    expect(screen.getAllByText("held").length).toBeGreaterThan(0);
    expect(screen.getAllByText("removed").length).toBeGreaterThan(0);
    expect(screen.getByText(/he lives at 123 Example Street/)).toBeInTheDocument();
    expect(screen.getByText(/spam link farm/)).toBeInTheDocument();
    // Report volume is labelled as a signal, never the verdict.
    expect(screen.getByText(/17 reports \(signal only\)/)).toBeInTheDocument();
    expect(screen.getByText("banned actors")).toBeInTheDocument();
    expect(screen.getByText(/Open appeals \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/that address is a public business/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View in thread/ })).toHaveAttribute(
      "href",
      "/thread/th1#p24420009",
    );
  });

  it("restore fires immediately; remove needs a confirming second tap; queue refreshes", async () => {
    renderMod();
    await loadQueue();

    fireEvent.click(screen.getAllByRole("button", { name: "Restore" })[0]);
    await waitFor(() =>
      expect(postModAction).toHaveBeenCalledWith("sekret-token", {
        action: "restore",
        targetType: "post",
        targetId: "post-9",
      }),
    );
    await waitFor(() => expect(fetchModQueue).toHaveBeenCalledTimes(2));

    const remove = screen.getByRole("button", { name: "Remove" });
    fireEvent.click(remove);
    expect(postModAction).toHaveBeenCalledTimes(1); // armed only
    fireEvent.click(screen.getByRole("button", { name: /Confirm remove/ }));
    await waitFor(() =>
      expect(postModAction).toHaveBeenCalledWith("sekret-token", {
        action: "remove",
        targetType: "post",
        targetId: "post-9",
      }),
    );
  });

  it("a rejected token shows a plain error and no queue", async () => {
    fetchModQueue.mockRejectedValue(new ApiError(404, "not found"));
    renderMod();
    fireEvent.change(screen.getByLabelText("Admin token"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Load queue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Token rejected/);
    expect(screen.queryByText(/possible doxxing/)).toBeNull();
  });

  it("empty queue says so", async () => {
    fetchModQueue.mockResolvedValue({ queue: [], appeals: [], metrics: {} });
    renderMod();
    fireEvent.change(screen.getByLabelText("Admin token"), { target: { value: "tok" } });
    fireEvent.click(screen.getByRole("button", { name: "Load queue" }));
    expect(await screen.findByText(/Queue clear/)).toBeInTheDocument();
  });
});
