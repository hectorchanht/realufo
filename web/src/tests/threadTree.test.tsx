// Expandable comments + report button on the Thread screen (Hector
// 2026-12-24). Same mock boundaries as tests/thread.test.tsx; the report
// mutation is a spy that succeeds synchronously so the confirmation copy
// can be asserted.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import type { Post, ThreadDetail } from "../api/types";
import Thread from "../screens/Thread";

const mockOpenComposer = vi.fn();
const mockReportMutate = vi.fn(
  (_vars: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.(),
);

vi.mock("../overlays/OverlayProvider", () => ({
  useOverlay: () => ({ openComposer: mockOpenComposer, openViewer: vi.fn(), toast: vi.fn() }),
}));

const useThreadMock = vi.fn();
vi.mock("../api/queries", () => ({
  isVotedLocally: () => false,
  useBootstrap: () => ({ data: undefined }),
  useThread: (id: string) => useThreadMock(id),
  usePoll: () => ({ data: undefined }),
  useCastPoll: () => ({ mutate: vi.fn(), isPending: false }),
  useVote: () => ({ mutate: vi.fn(), isPending: false }),
  useReportPost: () => ({ mutate: mockReportMutate, isPending: false }),
  useRecord: () => ({ data: undefined }),
}));

function post(no: number, body: string, isOp = false): Post {
  return {
    id: `post-${no}`,
    no,
    thread_id: "th1",
    body,
    handle: null,
    stance: null,
    votes: 0,
    source_record_id: null,
    image_kind: null,
    image_label: null,
    isOp,
    created_at: "2026-12-24",
    ago: "1h",
    handleShow: null,
  };
}

function detail(posts: Post[]): ThreadDetail {
  return {
    thread: {
      id: "th1",
      no: 24420001,
      board_id: "board-1",
      boardSlug: "/uap/",
      accent: "#9184d9",
      title: "Expandable comments",
      op_body: posts[0]?.body ?? "",
      stance: null,
      reply_count: posts.length - 1,
      img_count: 0,
      votes: 3,
      hot: 0,
      ago: "2h",
      tags: [],
      op_handle: null,
      op_id: "post-24420001",
      mins: null,
      source_record_id: null,
      case_slug: null,
      created_at: "2026-12-24",
    },
    sourceRecord: null,
    posts,
  };
}

// OP → A (quotes OP) → B (quotes A) → C (quotes B); R is an unquoted root.
const nested = detail([
  post(24420001, "OP body", true),
  post(24420002, ">>24420001 first level A"),
  post(24420003, ">>24420002 second level B"),
  post(24420004, ">>24420003 third level C"),
  post(24420005, "unquoted root R"),
]);

function renderThread(path = "/thread/th1") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/thread/:id" element={<Thread />} />
      </Routes>
    </MemoryRouter>,
  );
}

const scrollSpy = vi.fn();
beforeEach(() => {
  mockOpenComposer.mockReset();
  mockReportMutate.mockClear();
  scrollSpy.mockClear();
  Element.prototype.scrollIntoView = scrollSpy;
  useThreadMock.mockReset();
  useThreadMock.mockReturnValue({ data: nested, isLoading: false });
});

describe("Thread expandable comments", () => {
  it("defaults to roots + OP's first level; deeper replies hide behind View N replies", () => {
    renderThread();
    expect(screen.getByText(/OP body/)).toBeInTheDocument();
    expect(screen.getByText(/first level A/)).toBeInTheDocument();
    expect(screen.getByText(/unquoted root R/)).toBeInTheDocument();
    expect(screen.queryByText(/second level B/)).toBeNull();
    expect(screen.queryByText(/third level C/)).toBeNull();

    // A carries the whole hidden subtree count (B + C), collapsed.
    const toggle = screen.getByRole("button", { name: /View 2 replies/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle.className).toContain("min-h-[44px]");
  });

  it("expanding reveals the next level; collapsing hides the whole subtree again", () => {
    const { container } = renderThread();
    fireEvent.click(screen.getByRole("button", { name: /View 2 replies/ }));
    expect(screen.getByText(/second level B/)).toBeInTheDocument();
    expect(screen.queryByText(/third level C/)).toBeNull(); // B still collapsed

    const hide = container.querySelector('[data-replies-toggle="24420002"]')!;
    expect(hide).toHaveTextContent("Hide replies");
    expect(hide).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: /View 1 reply/ }));
    expect(screen.getByText(/third level C/)).toBeInTheDocument();

    // Collapse A (its own toggle, not the OP's): B and C both leave the DOM.
    fireEvent.click(container.querySelector('[data-replies-toggle="24420002"]')!);
    expect(screen.queryByText(/second level B/)).toBeNull();
    expect(screen.queryByText(/third level C/)).toBeNull();
    expect(screen.getByText(/first level A/)).toBeInTheDocument();
  });

  it("shows the first 3 children, then Show N more replies reveals the rest", () => {
    const many = detail([
      post(24420001, "OP body", true),
      ...[2, 3, 4, 5, 6].map((i) => post(24420000 + i, `>>24420001 child ${i}`)),
    ]);
    useThreadMock.mockReturnValue({ data: many, isLoading: false });
    renderThread();
    expect(screen.getByText(/child 4/)).toBeInTheDocument();
    expect(screen.queryByText(/child 5/)).toBeNull();
    expect(screen.queryByText(/child 6/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show 2 more replies" }));
    expect(screen.getByText(/child 5/)).toBeInTheDocument();
    expect(screen.getByText(/child 6/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show \d+ more/ })).toBeNull();
  });

  it("deep link #p<no> expands ancestors, highlights and scrolls to the post", () => {
    const { container } = renderThread("/thread/th1#p24420004");
    expect(screen.getByText(/second level B/)).toBeInTheDocument();
    expect(screen.getByText(/third level C/)).toBeInTheDocument();
    const target = container.querySelector("#p24420004")!;
    expect(target).toHaveAttribute("data-highlighted", "true");
    expect(scrollSpy).toHaveBeenCalled();
  });

  it("clicking a >>quote link reveals a post hidden in a collapsed subtree", () => {
    // R's parent is the OP (first quote, so R stays visible); its second
    // quote points at deep, hidden C — the link must expand A and B.
    const withQuote = detail([
      ...nested.posts.slice(0, 4),
      post(24420005, ">>24420001 see also >>24420004 quoting deep C"),
    ]);
    useThreadMock.mockReturnValue({ data: withQuote, isLoading: false });
    const { container } = renderThread();
    expect(screen.queryByText(/third level C/)).toBeNull();

    const root = container.querySelector("#p24420005")!;
    fireEvent.click(within(root as HTMLElement).getByRole("link", { name: ">>24420004" }));
    expect(screen.getByText(/third level C/)).toBeInTheDocument();
    expect(container.querySelector("#p24420004")).toHaveAttribute("data-highlighted", "true");
  });

  it("backlinks survive nesting: OP lists its direct quoter", () => {
    const { container } = renderThread();
    const op = container.querySelector("#p24420001")!;
    expect(op.querySelector('a[href="#p24420002"]')).toHaveTextContent(">>24420002");
  });

  it("reply still opens the composer quoting the post", () => {
    renderThread();
    fireEvent.click(screen.getByRole("button", { name: "Reply to No.24420002" }));
    expect(mockOpenComposer).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "reply", threadId: "th1", presetBody: ">>24420002\n" }),
    );
  });
});

describe("Thread report button", () => {
  it("reports a reply with a reason and confirms evidence-based review", () => {
    renderThread();
    const btn = screen.getByRole("button", { name: "Report No.24420002" });
    expect(btn.className).toContain("min-h-[44px]");
    fireEvent.click(btn);

    // The picker states the justice rule before any reason is picked.
    expect(screen.getByText(/number of reports alone never removes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Spam" }));

    expect(mockReportMutate).toHaveBeenCalledWith(
      { targetType: "post", targetId: "post-24420002", reason: "spam" },
      expect.anything(),
    );
    expect(screen.getByText(/report received\. A moderator reviews the evidence/)).toBeInTheDocument();
  });

  it("reporting the OP targets the thread", () => {
    renderThread();
    fireEvent.click(screen.getByRole("button", { name: "Report No.24420001" }));
    fireEvent.click(screen.getByRole("button", { name: "Doxxing / personal info" }));
    expect(mockReportMutate).toHaveBeenCalledWith(
      { targetType: "thread", targetId: "th1", reason: "doxxing" },
      expect.anything(),
    );
  });
});
