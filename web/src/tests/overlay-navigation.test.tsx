// Regression test for the "blank page on composer open" production crash.
//
// Root cause: <OverlayHost/> (which renders <Composer/>) was mounted as a
// SIBLING of <RouterProvider/> in App.tsx, but Composer calls useNavigate()
// (to jump to a newly created /thread/:id). useNavigate() throws without a
// <Router> ancestor, so opening the composer crashed the whole React tree —
// a white screen. The per-task composer test masked this by mocking
// useNavigate; this test uses the REAL react-router navigation so the
// dependency is exercised for real.
//
// The fix mounts OverlayHost INSIDE the router tree (AppShell). This test
// mirrors that: OverlayHost lives inside <MemoryRouter/>, the Composer renders
// with a real useNavigate, and a new-thread submit actually navigates.
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { OverlayProvider, OverlayHost, useOverlay } from "../overlays/OverlayProvider";

// Mock only the data mutations (no network); react-router navigation is REAL.
vi.mock("../api/queries", () => ({
  useAddComment: () => ({ mutate: vi.fn(), isPending: false }),
  useAddCaseComment: () => ({ mutate: vi.fn(), isPending: false }),
  useReply: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateThread: () => ({
    mutate: (_vars: unknown, opts?: { onSuccess?: (d: { thread: { id: string } }) => void }) =>
      opts?.onSuccess?.({ thread: { id: "ut_TEST" } }),
    isPending: false,
  }),
}));

function Opener() {
  const { openComposer } = useOverlay();
  return (
    <button type="button" onClick={() => openComposer({ mode: "newThread", boardId: "uap" })}>
      open composer
    </button>
  );
}

function LocationProbe() {
  const { pathname } = useLocation();
  return <div data-testid="path">{pathname}</div>;
}

// The overlays are lazy chunks: load them before the clock of a findBy* starts.
beforeAll(async () => {
  await import("../overlays/Composer");
}, 60_000);

describe("overlay navigation — Composer must render inside the router", () => {
  it("opens the composer and navigates on new-thread submit without crashing", async () => {
    render(
      <OverlayProvider>
        <MemoryRouter initialEntries={["/boards"]}>
          <Opener />
          <LocationProbe />
          <OverlayHost />
        </MemoryRouter>
      </OverlayProvider>,
    );

    // Opening the composer renders <Composer/>, which calls useNavigate() for
    // real — this line throws (and the test fails) if OverlayHost/Composer is
    // ever placed outside a <Router> again.
    fireEvent.click(screen.getByText("open composer"));
    expect(await screen.findByText("NEW THREAD")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Say your piece. Keep it sourced."), {
      target: { value: "a real theory worth its own thread" },
    });
    fireEvent.click(screen.getByRole("button", { name: "POST" }));

    await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/thread/ut_TEST"));
  });
});

describe("overlay navigation — browser Back closes the open overlay", () => {
  function renderAt(path: string) {
    render(
      <OverlayProvider>
        <MemoryRouter initialEntries={[path]}>
          <Opener />
          <LocationProbe />
          <OverlayHost />
        </MemoryRouter>
      </OverlayProvider>,
    );
  }

  it("Back closes the composer instead of leaving the page", async () => {
    renderAt("/board/uap");
    fireEvent.click(screen.getByText("open composer"));
    expect(await screen.findByText("NEW THREAD")).toBeInTheDocument();

    window.history.back();

    await waitFor(() => expect(screen.queryByText("NEW THREAD")).not.toBeInTheDocument());
    expect(screen.getByTestId("path").textContent).toBe("/board/uap");
  });

  it("closing via the close button pops the overlay's history entry", async () => {
    renderAt("/board/uap");
    fireEvent.click(screen.getByText("open composer"));
    expect(window.history.state?.overlay).toBe(true);

    fireEvent.click(await screen.findByLabelText("Close composer"));

    await waitFor(() => expect(window.history.state?.overlay).toBeFalsy());
  });
});
