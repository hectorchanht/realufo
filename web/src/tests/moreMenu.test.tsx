// The More menu closes on a real page change only. It used to run its "close on
// navigation" effect at mount too, and React runs that effect after the button is
// on screen: a tap in between was undone, so the menu never opened. On CI this was
// the flaky "feature off: no tab…" in ask.test.tsx (2026-12-26).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import { MoreMenu } from "../components/MoreMenu";
import { ThemeProvider } from "../theme/ThemeProvider";

const env = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const menu = () => document.querySelector('nav[aria-label="More"]');

describe("MoreMenu", () => {
  let root: Root | undefined;
  let host: HTMLElement | undefined;
  let actEnv: boolean | undefined;
  beforeEach(() => { actEnv = env.IS_REACT_ACT_ENVIRONMENT; }); // set by testing-library's beforeAll
  afterEach(() => {
    root?.unmount();
    host?.remove();
    root = host = undefined;
    env.IS_REACT_ACT_ENVIRONMENT = actEnv;
  });

  it("a tap that lands before the mount effects have run still opens the menu", async () => {
    // No act(): it would flush the effects before the tap, which a browser does not.
    env.IS_REACT_ACT_ENVIRONMENT = false;
    host = document.body.appendChild(document.createElement("div"));
    const tapped = new Promise<void>((resolve) => {
      // Runs as a microtask of the commit, so before React's passive effects.
      const seen = new MutationObserver(() => {
        const btn = host!.querySelector("button");
        if (!btn) return;
        seen.disconnect();
        btn.click();
        resolve();
      });
      seen.observe(host!, { childList: true, subtree: true });
    });
    root = createRoot(host);
    root.render(<ThemeProvider><MemoryRouter><MoreMenu items={[]} activeTab="archive" /></MemoryRouter></ThemeProvider>);
    await tapped;
    await new Promise((r) => setTimeout(r, 50)); // let every pending effect and render finish
    expect(menu()).not.toBeNull();
  });

  it("closes when the page changes under it, and stays closed on the way back", async () => {
    const router = createMemoryRouter([{ path: "*", element: <MoreMenu items={[]} activeTab="archive" /> }], { initialEntries: ["/a"] });
    render(<ThemeProvider><RouterProvider router={router} /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(menu()).not.toBeNull();
    await act(() => router.navigate("/b"));
    expect(menu()).toBeNull();
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/a");
    expect(menu()).toBeNull();
  });
});
