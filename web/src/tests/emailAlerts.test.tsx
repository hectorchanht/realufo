import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import EmailAlerts from "../components/EmailAlerts";
import { api } from "../api/client";

vi.mock("../api/client", () => ({ api: { post: vi.fn() } }));
const post = vi.mocked(api.post);
beforeEach(() => { post.mockReset(); });

const submit = (email: string) => {
  const { container } = render(<EmailAlerts />);
  fireEvent.change(screen.getByLabelText(/Email for alerts/), { target: { value: email } });
  fireEvent.submit(container.querySelector("form")!);
  return container.querySelector("form")!;
};

describe("EmailAlerts", () => {
  it.each([
    [{ ok: true, sent: true }, /Check your inbox/],
    [{ ok: true, sent: false }, /confirm email failed to send/],
    [{ ok: true, already: true }, /already subscribed/],
  ])("tells the reader what happened: %j", async (reply, text) => {
    post.mockResolvedValue(reply);
    submit("  a@example.com ");
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/api/email/subscribe", { email: "a@example.com" });
  });

  it("an error keeps the form so the reader can retry", async () => {
    post.mockRejectedValueOnce(new Error("400"));
    submit("a@example.com");
    expect(await screen.findByText(/Could not subscribe/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email for alerts/)).toHaveValue("a@example.com");
  });

  it("a second submit while sending is ignored", () => {
    post.mockReturnValue(new Promise(() => {}));
    const form = submit("a@example.com");
    fireEvent.submit(form);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("a blank address is never sent", () => {
    submit("   ");
    expect(post).not.toHaveBeenCalled();
  });
});
