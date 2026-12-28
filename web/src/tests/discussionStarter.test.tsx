import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { ASK_PROVIDERS, DEFAULT_PICK } from "../../../worker/lib/askModels";
import { pickAskModel } from "../lib/askAi";
import { DiscussionStarter, STARTER_MAX_COMMENTS } from "../components/DiscussionStarter";

let mockData: { question: string | null } | undefined = { question: "Does this memo contradict the official story?" };
const rewrite = vi.fn();
vi.mock("../api/queries", () => ({
  useAskModels: () => ({ data: { models: [] }, error: null, isFetching: false }),
  useDiscussionStarter: () => ({ data: mockData, isLoading: false }),
  useRewriteStarter: () => ({ mutate: rewrite, isPending: false, error: null }),
}));

const onReply = vi.fn();
const renderStarter = (commentCount: number, recordId = "rec1") =>
  render(<DiscussionStarter recordId={recordId} commentCount={commentCount} onReply={onReply} />);

beforeEach(() => {
  mockData = { question: "Does this memo contradict the official story?" };
  onReply.mockReset();
  rewrite.mockReset();
  localStorage.clear();
});

describe("DiscussionStarter", () => {
  it("renders the AI-labeled question on a quiet record", () => {
    renderStarter(0);
    expect(screen.getByText("AI discussion starter")).toBeTruthy();
    expect(screen.getByText("Does this memo contradict the official story?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reply" })).toBeTruthy();
  });

  it("hides once discussion is alive", () => {
    const { container } = renderStarter(STARTER_MAX_COMMENTS);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the server has no question", () => {
    mockData = { question: null };
    const { container } = renderStarter(0);
    expect(container).toBeEmptyDOMElement();
  });

  it("dismiss hides the card and persists per record", () => {
    const { container, unmount } = renderStarter(0, "rec-dismiss");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(container).toBeEmptyDOMElement();
    expect(localStorage.getItem("realufo.starter.dismissed.rec-dismiss")).toBe("1");
    // stays dismissed on remount
    unmount();
    const rerender = renderStarter(0, "rec-dismiss");
    expect(rerender.container).toBeEmptyDOMElement();
  });

  it("Reply focuses the quick-reply bar via onReply", () => {
    renderStarter(1);
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(onReply).toHaveBeenCalledTimes(1);
  });

  it("rewrites with the reader's picked model only on a tap, and names the model", () => {
    const free = { id: "@cf/vendor/other-model" };
    act(() => pickAskModel(DEFAULT_PICK.provider, DEFAULT_PICK.model));
    renderStarter(0);
    fireEvent.click(screen.getByRole("button", { name: "Change AI model" }));
    expect(screen.getByRole("button", { name: "Rewrite question" })).toHaveAttribute("aria-disabled", "true"); // already by this model
    act(() => pickAskModel(ASK_PROVIDERS[0].id, free.id));
    expect(rewrite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Rewrite question" }));
    expect(rewrite.mock.calls[0][0]).toMatchObject({ provider: ASK_PROVIDERS[0].id, model: free.id });
    act(() => rewrite.mock.calls[0][1].onSuccess({ question: "A rewritten question?" }));
    expect(screen.getByText("A rewritten question?")).toBeTruthy();
    expect(screen.queryByText("Does this memo contradict the official story?")).toBeNull();
  });
});
