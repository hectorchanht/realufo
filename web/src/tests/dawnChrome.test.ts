// Seam: RealUFO wears the ONE shared Dawn footer (lib/dawn-chrome v1).
// `node scripts/dawn-chrome.mjs check` (repo root) covers drift from the component and
// `node scripts/dawn-chrome-spa-check.mjs web/dist` the built shell + bundle; these
// fail if the app stops rendering it or a hand-rolled <footer> returns.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { region } from "../components/DawnFooter";

// vitest runs from web/ (pnpm -C web test)
const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

describe("dawn chrome", () => {
  it("the footer region carries the fleet band + legal line; index.html the style region", () => {
    const f = region(read("src/chrome/dawn-chrome.html"), "footer");
    expect(f).toContain('data-dawn-chrome="footer"');
    for (const href of ["https://dawnstudio.app/", "https://dawnstudio.app/apps", "https://dawnstudio.app/privacy"]) expect(f).toContain(`href="${href}"`);
    expect(f).toContain("© 2026 Dawn Studio");
    expect(read("index.html")).toMatch(/<!--dawn-chrome:style-->[\s\S]*data-dawn-chrome="style"[\s\S]*<!--\/dawn-chrome:style-->/);
  });

  it("a missing region fails loudly", () => {
    expect(() => region("<!--dawn-chrome:footer--><!--/dawn-chrome:footer-->", "footer")).toThrow(/footer region missing/);
  });

  it("AppShell mounts DawnFooter after the site index; no hand-rolled <footer> in the app", () => {
    const shell = read("src/components/AppShell.tsx");
    expect(shell).toMatch(/<SiteFooter \/>\s*<DawnFooter \/>/);
    expect(read("src/components/SiteFooter.tsx")).not.toMatch(/<footer\b/);
    expect(read("src/components/DawnFooter.tsx")).not.toMatch(/\{\{\s*__html:/);
  });
});
