import "@testing-library/jest-dom";
import { configure } from "@testing-library/react";
import { afterEach } from "vitest";

// findBy*/waitFor default to 1 s. Lazy route chunks (Map pulls in the map library)
// take longer than that on a busy machine, which made the full suite flaky
// (shell "More … lights on a More page", askShared) while each file passed alone.
// A passing wait still returns as soon as its condition holds.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no blob URLs; stub them so components can preview picked files
// (tests that care spy on these).
URL.createObjectURL ??= () => "blob:jsdom";
URL.revokeObjectURL ??= () => {};

// Node 25+ ships its own Web Storage globals: `localStorage`/`sessionStorage` exist but are
// undefined unless node runs with --localstorage-file, and they shadow jsdom's. On a default
// Node 25/26 that broke ~135 tests (".setItem of undefined"). Put jsdom's Storage back so the
// suite gives the same result on any Node, not only the pinned 22.
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom?.window;
for (const k of ["localStorage", "sessionStorage"] as const) {
  if (dom && !globalThis[k]) Object.defineProperty(globalThis, k, { value: dom[k], configurable: true, writable: true });
}

// jsdom has no showModal/close: open and shut the kit Dialog here. Focus, inertness and the
// top layer are the browser's; e2e/kit-controls.mjs checks those in Chrome.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

// Closing an overlay pops its history entry a task later (OverlayProvider). Left pending, that pop
// closes the next test's overlay: let it land, or drop the entry of an overlay left open.
afterEach(async () => {
  if (!window.history.state?.overlay) return;
  await new Promise((r) => {
    window.addEventListener("popstate", r, { once: true });
    setTimeout(r, 200);
  });
  window.history.replaceState(null, "");
});
