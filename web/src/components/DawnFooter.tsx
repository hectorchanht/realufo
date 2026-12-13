// The shared Dawn footer (https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs),
// generated from dawn-chrome.json into src/chrome/dawn-chrome.html
// (node scripts/dawn-chrome.mjs sync at the repo root). Rendered verbatim — never
// hand-edit the markup. The site index above it (SiteFooter) is RealUFO content.
import chromeHtml from "../chrome/dawn-chrome.html?raw";

export const region = (html: string, name: string): string => {
  const open = `<!--dawn-chrome:${name}-->`;
  const a = html.indexOf(open);
  const b = html.indexOf(`<!--/dawn-chrome:${name}-->`, a);
  if (a < 0 || b < 0 || !html.slice(a, b).includes(`data-dawn-chrome="${name}"`))
    throw new Error(`dawn-chrome: ${name} region missing from src/chrome/dawn-chrome.html`);
  return html.slice(a + open.length, b).trim();
};

// Module constant: React 19 re-assigns innerHTML whenever the object changes identity.
const FOOTER_HTML = { __html: region(chromeHtml, "footer") };

export default function DawnFooter() {
  return <div style={{ display: "contents" }} dangerouslySetInnerHTML={FOOTER_HTML} />;
}
