// CiteButton: the modal is the kit Dialog, portaled to <body> so taps and swipes
// in it stay out of the doc screen's touch handlers.
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { OverlayProvider } from "../overlays/OverlayProvider";
import CiteButton from "../components/CiteButton";

const rec = { id: "DOW-UAP-PR143", agency_full: "Department of War", title: "Unresolved UAP Report, Yellow Sea, 2023", doc_date: "2023" };

function setup() {
  // Mimic Doc.tsx: the screen root carries the filling fadeup animation.
  const { container } = render(
    <OverlayProvider>
      <div data-screen="doc" style={{ animation: "fadeup .28s ease both" }}>
        <CiteButton record={rec} />
      </div>
    </OverlayProvider>,
  );
  return container;
}

function openModal() {
  fireEvent.click(screen.getByRole("button", { name: "Cite this record" }));
  return screen.getByRole("dialog", { name: "Cite this record" });
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("CiteButton modal", () => {
  it("portals the dialog to <body>, outside the animated screen div", () => {
    const container = setup();
    const dialog = openModal();
    expect(document.body.contains(dialog)).toBe(true);
    expect(container.contains(dialog)).toBe(false);
    expect(dialog.parentElement).toBe(document.body);
  });

  it("shows the citation with format tabs and a copy button", () => {
    setup();
    const dialog = openModal();
    expect(dialog).toHaveTextContent("Department of War");
    expect(dialog).toHaveTextContent("/doc/DOW-UAP-PR143");
    fireEvent.click(screen.getByRole("tab", { name: "BibTeX" }));
    expect(dialog).toHaveTextContent("@misc{realufo:DOWUAPPR143,");
    expect(screen.getByRole("button", { name: "Copy BibTeX" })).toBeTruthy();
  });

  it("closes on backdrop tap and on Escape", () => {
    setup();
    let dialog = openModal();
    fireEvent.click(dialog.querySelector("h2")!); // inside the card: stays
    expect(dialog).toBeInTheDocument();
    fireEvent.click(dialog.querySelector(".place-items-center")!); // the dim
    expect(screen.queryByRole("dialog", { name: "Cite this record" })).toBeNull();

    dialog = openModal();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Cite this record" })).toBeNull();

    openModal();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Cite this record" })).toBeNull();
  });

  it("Escape does not trigger Doc's global Esc-leaves-the-file navigation", () => {
    // Doc.tsx registers a bubble-phase window keydown: Esc -> goBack(). The
    // kit claims the key on document, before window, so the page
    // doesn't navigate to /archive as the modal closes.
    const navigated: string[] = [];
    const docKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) navigated.push("/archive");
    };
    window.addEventListener("keydown", docKey); // bubble, like Doc
    try {
      setup();
      openModal();
      // Dispatch on an inner node so capture/bubble phases run as in a browser
      // (dispatching directly on window would collapse them to target phase).
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(screen.queryByRole("dialog", { name: "Cite this record" })).toBeNull();
      expect(navigated).toEqual([]);
    } finally {
      window.removeEventListener("keydown", docKey);
    }
  });

  it("renders nothing without a record", () => {
    render(
      <OverlayProvider>
        <CiteButton record={undefined} />
      </OverlayProvider>,
    );
    expect(screen.queryByRole("button", { name: "Cite this record" })).toBeNull();
  });
});
