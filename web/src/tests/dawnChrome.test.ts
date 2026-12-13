// Seam: RealUFO wears the ONE shared Dawn footer (lib/dawn-chrome v1).
// `node scripts/dawn-chrome.mjs check` (repo root) covers drift from the component and
// `node scripts/dawn-chrome-spa-check.mjs web/dist` the built shell + bundle; these
// fail if the app stops rendering it or a hand-rolled <footer> returns.
// Sources read as `?raw` (no node types in the web tsconfig: `tsc -b` runs in the deploy build).
import { describe, expect, it } from "vitest";
import { region } from "../components/DawnFooter";
import chromeHtml from "../chrome/dawn-chrome.html?raw";
import indexHtml from "../../index.html?raw";
import appShell from "../components/AppShell.tsx?raw";
import siteFooter from "../components/SiteFooter.tsx?raw";
import dawnFooter from "../components/DawnFooter.tsx?raw";

describe("dawn chrome", () => {
  it("the footer region carries the fleet band + legal line; index.html the style region", () => {
    const f = region(chromeHtml, "footer");
    expect(f).toContain('data-dawn-chrome="footer"');
    for (const href of ["https://dawnstudio.app/", "https://dawnstudio.app/apps", "https://dawnstudio.app/privacy"]) expect(f).toContain(`href="${href}"`);
    expect(f).toContain("© 2026 Dawn Studio");
    expect(indexHtml).toMatch(/<!--dawn-chrome:style-->[\s\S]*data-dawn-chrome="style"[\s\S]*<!--\/dawn-chrome:style-->/);
  });

  it("a missing region fails loudly", () => {
    expect(() => region("<!--dawn-chrome:footer--><!--/dawn-chrome:footer-->", "footer")).toThrow(/footer region missing/);
  });

  it("AppShell mounts DawnFooter after the site index; no hand-rolled <footer> in the app", () => {
    expect(appShell).toMatch(/<SiteFooter \/>\s*<DawnFooter \/>/);
    expect(siteFooter).not.toMatch(/<footer\b/);
    expect(dawnFooter).not.toMatch(/\{\{\s*__html:/);
  });
});
