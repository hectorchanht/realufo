// Modal focus contract: focus moves in, Tab wraps, the page behind is inert, focus returns on close.
import { describe, it, expect } from "vitest";
import { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useModal } from "../lib/useModal";

function Page({ open, empty = false, auto = false }: { open: boolean; empty?: boolean; auto?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, open);
  return (
    <>
      <main data-testid="page"><button>opener</button></main>
      <div aria-live="polite" data-testid="live" />
      {open && (
        <div ref={ref} data-testid="modal">
          {!empty && (<><button>first</button><button disabled>off</button><button data-autofocus={auto || undefined}>last</button></>)}
        </div>
      )}
    </>
  );
}
const btn = (name: string) => screen.getByText(name);

describe("useModal", () => {
  it("moves focus in, makes the page inert but not live regions, and undoes both on close", () => {
    const { rerender } = render(<Page open={false} />);
    btn("opener").focus();
    rerender(<Page open />);
    expect(btn("first")).toHaveFocus();
    expect(screen.getByTestId("page")).toHaveAttribute("inert");
    expect(screen.getByTestId("live")).not.toHaveAttribute("inert");
    rerender(<Page open={false} />);
    expect(screen.getByTestId("page")).not.toHaveAttribute("inert");
    expect(btn("opener")).toHaveFocus();
  });

  it("Tab and Shift+Tab wrap at the ends, skipping disabled controls", () => {
    render(<Page open />);
    btn("last").focus();
    expect(fireEvent.keyDown(btn("last"), { key: "Tab" })).toBe(false); // false = default prevented
    expect(btn("first")).toHaveFocus();
    fireEvent.keyDown(btn("first"), { key: "Tab", shiftKey: true });
    expect(btn("last")).toHaveFocus();
  });

  it("leaves Tab between the ends and other keys to the browser", () => {
    render(<Page open />);
    expect(fireEvent.keyDown(btn("first"), { key: "Tab" })).toBe(true);
    btn("last").focus();
    expect(fireEvent.keyDown(btn("last"), { key: "Enter" })).toBe(true);
  });

  it("data-autofocus wins over the first control", () => {
    render(<Page open auto />);
    expect(btn("last")).toHaveFocus();
  });

  it("with nothing focusable the container takes focus and Tab cannot leave", () => {
    render(<Page open empty />);
    const modal = screen.getByTestId("modal");
    expect(modal).toHaveFocus();
    expect(fireEvent.keyDown(modal, { key: "Tab" })).toBe(false);
  });
});
