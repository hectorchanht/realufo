// Every popup that hangs on a button is placed by Floating UI (lib/useAnchored.ts,
// conv-696): next to its trigger and inside the view, wherever the trigger sits.
// They were pinned with `absolute top-full`, so one near an edge opened off screen,
// and the style menu was cut off by the scrolling row it sits in.
// jsdom has no layout, so the boxes below stand in for it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { MediaHelp } from "../components/MediaHelp";
import { MoreMenu } from "../components/MoreMenu";
import { SkinPicker } from "../components/console/MediaConsole";
import { ThemeProvider } from "../theme/ThemeProvider";

const PAD = 8;
let view = { w: 320, h: 640 };
let trigger = new DOMRect(0, 0, 44, 44);
let panel = { w: 228, h: 120 };

const isTrigger = (el: Element) => el.matches("button[aria-expanded]");
const isPanel = (el: Element) => el.matches("[data-popup]");

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (isTrigger(this)) return trigger;
    if (isPanel(this)) return new DOMRect(0, 0, panel.w, panel.h);
    return new DOMRect(0, 0, view.w, view.h);
  });
  const size = (axis: "w" | "h") =>
    function (this: Element) {
      return isPanel(this) ? panel[axis] : isTrigger(this) ? 44 : view[axis];
    };
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(size("w"));
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(size("h"));
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(size("w"));
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(size("h"));
});
afterEach(() => vi.restoreAllMocks());

/** Where the open popup was put, from the inline style Floating UI writes. */
async function placed() {
  await act(async () => {}); // computePosition answers in a microtask
  const el = document.querySelector<HTMLElement>("[data-popup]");
  expect(el, "no popup on screen").not.toBeNull();
  const [, tx, ty] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el!.style.transform) ?? [];
  expect(tx, "the popup has no computed position").toBeDefined();
  return { left: Number(tx), top: Number(ty), right: Number(tx) + panel.w, bottom: Number(ty) + panel.h };
}

const popups: { name: string; button: string; ui: ReactElement }[] = [
  { name: "help panel", button: "How to use the media tools", ui: <MediaHelp media="video" touch /> },
  { name: "style menu", button: "Console style", ui: <SkinPicker skin="simple" onPick={() => {}} /> },
  { name: "More dropdown", button: "More", ui: <MoreMenu items={[]} activeTab="archive" /> },
];

describe.each(popups)("$name", ({ button, ui }) => {
  const open = () => {
    render(<ThemeProvider><MemoryRouter>{ui}</MemoryRouter></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: button }));
  };

  it.each([
    ["left", 0],
    ["middle", 138],
    ["right", 276],
  ])("at 320px, trigger at the %s edge: opens right under it, inside the view", async (_side, x) => {
    view = { w: 320, h: 640 };
    trigger = new DOMRect(x, 100, 44, 44);
    panel = { w: 228, h: 120 };
    open();
    const box = await placed();
    expect(box.left).toBeGreaterThanOrEqual(PAD);
    expect(box.right).toBeLessThanOrEqual(view.w - PAD);
    expect(box.top).toBeGreaterThanOrEqual(trigger.bottom);
    expect(box.top).toBeLessThanOrEqual(trigger.bottom + PAD);
  });

  it("flips above a trigger at the bottom of the view", async () => {
    view = { w: 320, h: 640 };
    trigger = new DOMRect(100, 590, 44, 44);
    panel = { w: 228, h: 120 };
    open();
    const box = await placed();
    expect(box.bottom).toBeLessThanOrEqual(trigger.top);
    expect(box.bottom).toBeGreaterThanOrEqual(trigger.top - PAD);
    expect(box.top).toBeGreaterThanOrEqual(PAD);
  });

  it("closes on an outside click", async () => {
    trigger = new DOMRect(100, 100, 44, 44);
    open();
    await placed();
    const btn = screen.getByRole("button", { name: button });
    expect(btn).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerDown(document.body);
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
});
