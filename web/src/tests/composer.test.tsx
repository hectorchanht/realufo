// Composer overlay tests (Task 16). The query mutation hooks
// (useAddComment/useReply/useCreateThread) are mocked entirely — their real
// cache-update behavior is already covered by tests/queries.test.tsx; these
// tests only assert that Composer calls the *right* mutation with the right
// vars, and that the toast/empty-body/429 wiring behaves per
// docs/superpowers/FRONTEND-CONTEXT.md ("write endpoints may return 429 ...
// surface as a toast").
//
// A tiny `Opener` component calls `useOverlay().openComposer(opts)` on mount
// so each test can drive the *real* OverlayProvider/OverlayHost (not a mock
// of the overlay context itself) — this exercises the actual open/close/toast
// wiring end-to-end, only the network-touching mutation hooks are stubbed.
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useEffect } from "react";
import { ApiError, QueuedError } from "../api/client";
import { OverlayProvider, OverlayHost, useOverlay, type ComposerOpts } from "../overlays/OverlayProvider";

const mockAddCommentMutate = vi.fn();
const mockReplyMutate = vi.fn();
const mockCreateThreadMutate = vi.fn();
// Mutable per-test pending flag for useCreateThread's `isPending` — toggled by
// the in-flight-guard test below (same pattern as components.test.tsx's
// `mockBootstrapArchives`).
let mockCreateThreadPending = false;

vi.mock("../api/queries", () => ({
  useAddComment: () => ({ mutate: mockAddCommentMutate, isPending: false }),
  useAddCaseComment: () => ({ mutate: vi.fn(), isPending: false }),
  useReply: () => ({ mutate: mockReplyMutate, isPending: false }),
  useCreateThread: () => ({ mutate: mockCreateThreadMutate, isPending: mockCreateThreadPending }),
}));

function Opener({ opts }: { opts: ComposerOpts }) {
  const { openComposer } = useOverlay();
  useEffect(() => {
    openComposer(opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// Re-openable: drafts are kept per composer target until the post goes through.
function OpenButton({ opts }: { opts: ComposerOpts }) {
  const { openComposer } = useOverlay();
  return <button onClick={() => openComposer(opts)}>open composer</button>;
}

function renderReopenable(opts: ComposerOpts) {
  return render(
    <MemoryRouter>
      <OverlayProvider>
        <OpenButton opts={opts} />
        <OverlayHost />
      </OverlayProvider>
    </MemoryRouter>,
  );
}

// The overlay is a lazy chunk: wait for it.
async function renderComposer(opts: ComposerOpts) {
  const view = render(
    <MemoryRouter>
      <OverlayProvider>
        <Opener opts={opts} />
        <OverlayHost />
      </OverlayProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("dialog");
  return view;
}

// The overlays are lazy chunks: load them before the clock of a findBy* starts.
beforeAll(async () => {
  await import("../overlays/Composer");
}, 60_000);

beforeEach(() => {
  mockAddCommentMutate.mockReset();
  mockReplyMutate.mockReset();
  mockCreateThreadMutate.mockReset();
  mockCreateThreadPending = false;
});

describe("Composer", () => {
  it("shows the referencing-file chip and thread-title input for newThread mode with a refLabel", async () => {
    await renderComposer({ mode: "newThread", boardId: "uap", refLabel: "cia_report_1978.pdf" });

    expect(screen.getByText("REFERENCING FILE")).toBeInTheDocument();
    expect(screen.getByText("cia_report_1978.pdf")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Thread title")).toBeInTheDocument();
  });

  it("stance row scrolls horizontally; pills never squeeze or clip (Analyst stays reachable on phones)", async () => {
    await renderComposer({ mode: "newThread", boardId: "uap" });

    const row = screen.getByRole("button", { name: /believer/i }).parentElement!;
    expect(row.hasAttribute("data-scroll")).toBe(true);
    expect(row.className).toContain("overflow-x-auto");
    expect(row.className).not.toContain("flex-wrap");
    expect(row.className).toContain("[&>*]:flex-none");
    for (const label of ["Neutral", "Believer", "Skeptic", "Analyst"]) {
      const pill = screen.getByRole("button", { name: new RegExp(label, "i") });
      expect(row.contains(pill)).toBe(true);
      expect(pill.className).toContain("flex-none");
      expect(pill.className).toContain("whitespace-nowrap");
      expect(pill.className).not.toContain("flex-1");
    }
  });

  it("toasts 'Say something first' and does not submit when the body is empty", async () => {
    await renderComposer({ mode: "newThread", boardId: "uap" });

    fireEvent.click(screen.getByRole("button", { name: /post/i }));

    expect(screen.getByText(/Say something first/)).toBeInTheDocument();
    expect(mockCreateThreadMutate).not.toHaveBeenCalled();
  });

  it("submits a filled newThread composer with source_record_id and op_body", async () => {
    await renderComposer({
      mode: "newThread",
      boardId: "uap",
      sourceRecordId: "rec42",
      refLabel: "cia_report_1978.pdf",
    });

    fireEvent.change(screen.getByPlaceholderText("Thread title"), {
      target: { value: "Something strange over the coast" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), {
      target: { value: "Saw three lights moving in formation." },
    });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));

    expect(mockCreateThreadMutate).toHaveBeenCalledTimes(1);
    const [vars] = mockCreateThreadMutate.mock.calls[0];
    expect(vars).toMatchObject({
      board: "uap",
      title: "Something strange over the coast",
      op_body: "Saw three lights moving in formation.",
      source_record_id: "rec42",
    });
  });

  it("shows a promoted comment's image and sends it as image_ref; ✕ drops it", async () => {
    await renderComposer({ mode: "newThread", boardId: "uap", presetBody: "orb", presetImageUrl: "https://cdn/x/abc.png" });
    expect(screen.getByRole("button", { name: "View attached image" }).querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn/x/abc.png",
    );
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockCreateThreadMutate.mock.calls[0][0]).toMatchObject({ image_ref: "abc.png" });

    mockCreateThreadMutate.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockCreateThreadMutate.mock.calls[0][0].image_ref).toBeUndefined();
  });

  it("sends a picked image file with the reply", async () => {
    await renderComposer({ mode: "reply", threadId: "t1" });
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "timeline.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/attach image/i), { target: { files: [file] } });
    expect(screen.getByRole("button", { name: "View attached image 1 of 1" })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "see pic" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockReplyMutate.mock.calls[0][0]).toMatchObject({ body: "see pic", images: [file] });
  });

  it("attaches up to 4 images, lightbox previews each, posts them all", async () => {
    await renderComposer({ mode: "reply", threadId: "t1" });
    const files = [0, 1, 2].map((i) => new File([new Uint8Array([i])], `${i}.png`, { type: "image/png" }));
    fireEvent.change(screen.getByLabelText(/attach images/i), { target: { files } });
    expect(screen.getByRole("button", { name: "View attached image 1 of 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View attached image 3 of 3" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "View attached image 2 of 3" }));
    expect(screen.getByAltText("attached image full size")).toBeInTheDocument();
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    expect(screen.queryByAltText("attached image full size")).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "three pics" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockReplyMutate.mock.calls[0][0]).toMatchObject({ body: "three pics", images: files });
  });

  it("reply mode shows the reply-alert email field and sends it with the reply", async () => {
    await renderComposer({ mode: "reply", threadId: "t1" });
    expect(screen.getByPlaceholderText(/Email for reply alerts/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "quoting you" } });
    fireEvent.change(screen.getByPlaceholderText(/Email for reply alerts/i), { target: { value: " me@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    // client trims; the worker lowercases + validates
    expect(mockReplyMutate.mock.calls[0][0]).toMatchObject({ body: "quoting you", notify_email: "me@Example.com" });
  });

  it("reply mode without an email sends no notify_email", async () => {
    await renderComposer({ mode: "reply", threadId: "t1" });
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "no email" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockReplyMutate.mock.calls[0][0].notify_email).toBeUndefined();
  });

  it("comment mode (flat record comments) shows no email field", async () => {
    await renderComposer({ mode: "comment", recordId: "rec1" });
    expect(screen.queryByPlaceholderText(/Email for reply alerts/i)).not.toBeInTheDocument();
  });

  it("newThread mode sends notify_email for the OP", async () => {
    await renderComposer({ mode: "newThread", boardId: "uap" });
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "op body" } });
    fireEvent.change(screen.getByPlaceholderText(/Email for reply alerts/i), { target: { value: "op@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockCreateThreadMutate.mock.calls[0][0]).toMatchObject({ notify_email: "op@example.com" });
  });

  it("previews the picked image; ✕ removes it, frees the blob URL, and posts without it", async () => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview-1");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await renderComposer({ mode: "reply", threadId: "t1" });
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "timeline.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/attach image/i), { target: { files: [file] } });
    expect(create).toHaveBeenCalledWith(file);
    expect(screen.getByRole("button", { name: "View attached image 1 of 1" }).querySelector("img")).toHaveAttribute(
      "src",
      "blob:preview-1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove image 1" }));
    expect(screen.queryByRole("button", { name: /View attached image/ })).toBeNull();
    expect(revoke).toHaveBeenCalledWith("blob:preview-1");
    expect(screen.getByLabelText(/attach image/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "no pic" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockReplyMutate.mock.calls[0][0].images).toBeUndefined();
    create.mockRestore();
    revoke.mockRestore();
  });

  it("comment mode offers attach image and sends it with the comment", async () => {
    await renderComposer({ mode: "comment", recordId: "rec1" });
    const file = new File([new Uint8Array([1])], "c.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/attach image/i), { target: { files: [file] } });
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "pic read" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockAddCommentMutate.mock.calls[0][0]).toMatchObject({ body: "pic read", images: [file] });
  });

  it("frees the preview blob URL when the composer closes", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview-2");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await renderComposer({ mode: "reply", threadId: "t1" });
    const file = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/attach image/i), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: /close composer/i }));
    expect(revoke).toHaveBeenCalledWith("blob:preview-2");
    vi.restoreAllMocks();
  });

  it("toasts 'slow down — too many posts' when the mutation rejects with a 429 ApiError", async () => {
    mockCreateThreadMutate.mockImplementation((_vars: unknown, opts?: { onError?: (e: unknown) => void }) => {
      opts?.onError?.(new ApiError(429, "rate limited"));
    });

    await renderComposer({ mode: "newThread", boardId: "uap" });

    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), {
      target: { value: "Body text here" },
    });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));

    expect(screen.getByText(/slow down — too many posts/i)).toBeInTheDocument();
  });

  it("disables POST and ignores clicks while a mutation is already in flight (no duplicate submit on double-tap)", async () => {
    mockCreateThreadPending = true;
    await renderComposer({ mode: "newThread", boardId: "uap" });

    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), {
      target: { value: "Body text here" },
    });

    const postButton = screen.getByRole("button", { name: /post/i });
    // Astryx Button disables via aria-disabled (stays focusable); the
    // no-duplicate-submit outcome is what this test pins — handleSubmit's
    // own busy guard (belt-and-suspenders in Composer.tsx) enforces it.
    expect(postButton).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(postButton);
    expect(mockCreateThreadMutate).not.toHaveBeenCalled();
  });

  it("keeps the draft when dismissed and restores it when the same composer reopens", async () => {
    renderReopenable({ mode: "comment", recordId: "draft-1" });
    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "half-written read" } });
    fireEvent.click(screen.getByRole("button", { name: /close composer/i }));
    expect(screen.queryByPlaceholderText(/Say your piece/i)).toBeNull();

    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    expect(screen.getByPlaceholderText(/Say your piece/i)).toHaveValue("half-written read");
  });

  it("a post queued offline closes the composer and drops the draft", async () => {
    mockAddCommentMutate.mockImplementation((_v: unknown, o?: { onError?: (e: unknown) => void }) => o?.onError?.(new QueuedError()));
    renderReopenable({ mode: "comment", recordId: "draft-q" });
    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "offline read" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(screen.queryByPlaceholderText(/Say your piece/i)).toBeNull();
    expect(screen.queryByText(/Could not post/i)).toBeNull();

    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    expect(screen.getByPlaceholderText(/Say your piece/i)).toHaveValue("");
  });

  it("an image post offline says it needs a connection (and keeps the draft)", async () => {
    mockAddCommentMutate.mockImplementation((_v: unknown, o?: { onError?: (e: unknown) => void }) =>
      o?.onError?.(new ApiError(0, "Image posts need a connection")),
    );
    renderReopenable({ mode: "comment", recordId: "draft-img" });
    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "look at this" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(screen.getByText(/Image posts need a connection/)).toBeInTheDocument();
    expect(screen.queryByText(/Could not post/i)).toBeNull();
  });

  it("OverlayHost toasts outbox events", async () => {
    renderReopenable({ mode: "comment", recordId: "draft-t" });
    act(() => {
      window.dispatchEvent(new CustomEvent("outbox", { detail: { sent: 2, failed: [] } }));
    });
    expect(screen.getByText(/2 offline posts sent/)).toBeInTheDocument();
  });

  it("a submitted post clears its draft", async () => {
    mockAddCommentMutate.mockImplementation((_v: unknown, o?: { onSuccess?: (d: unknown) => void }) => o?.onSuccess?.({ comment: { id: "c1" } }));
    renderReopenable({ mode: "comment", recordId: "draft-2" });
    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "sent read" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    expect(mockAddCommentMutate).toHaveBeenCalled();

    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    expect(screen.getByPlaceholderText(/Say your piece/i)).toHaveValue("");
  });

  it("a failed post keeps the draft", async () => {
    mockAddCommentMutate.mockImplementation((_v: unknown, o?: { onError?: (e: unknown) => void }) => o?.onError?.(new Error("net")));
    renderReopenable({ mode: "comment", recordId: "draft-3" });
    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByPlaceholderText(/Say your piece/i), { target: { value: "unsent read" } });
    fireEvent.click(screen.getByRole("button", { name: /post/i }));
    fireEvent.click(screen.getByRole("button", { name: /close composer/i }));

    fireEvent.click(screen.getByText("open composer"));
    await screen.findByRole("dialog");
    expect(screen.getByPlaceholderText(/Say your piece/i)).toHaveValue("unsent read");
  });

  it("can't be dismissed while a post is sending", async () => {
    mockCreateThreadPending = true;
    await renderComposer({ mode: "newThread", boardId: "uap" });
    fireEvent.click(screen.getByRole("button", { name: /close composer/i }));
    expect(screen.getByPlaceholderText(/Say your piece/i)).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" }); // Esc is guarded the same way
    expect(screen.getByPlaceholderText(/Say your piece/i)).toBeInTheDocument();
  });

  it("Esc closes the attachment lightbox first, then the composer", async () => {
    await renderComposer({ mode: "reply", threadId: "t1" });
    const files = [new File([new Uint8Array([1])], "a.png", { type: "image/png" })];
    fireEvent.change(screen.getByLabelText(/attach images/i), { target: { files } });
    fireEvent.click(screen.getByRole("button", { name: /View attached image 1/ }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByAltText("attached image full size")).toBeNull();
    expect(screen.getByRole("dialog", { name: /post a reply/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /post a reply/i })).toBeNull();
  });
});
