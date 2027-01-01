// Dialogs, tabs and the help panel in real Chrome: what jsdom cannot show (focus, Tab, the top
// layer, paint). Serves web/dist, so build first. WAI-ARIA APG: modal dialog, tabs.
//   pnpm build && pnpm test:e2e        (E2E_DIST=<dir> drives another build)
// No Chrome = a red run, never a skip.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const WEB = new URL("..", import.meta.url).pathname;
const DIST = process.env.E2E_DIST ?? join(WEB, "dist");
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const fixture = (name) => JSON.parse(readFileSync(join(WEB, "../scripts/verify-fixtures", name), "utf8"));

const record = fixture("record-cia-uap-017.json");
const ID = record.record.id;
record.record.kind = "image";
record.assets = [{ role: "full", cdn_url: "/icon-512.png", mime: "image/png", width: 512, height: 512 }];
const thread = (id, title) => ({ id, no: 5, board_id: "uap", boardSlug: "/uap/", accent: "#9184d9", title, op_body: "lights", stance: "neutral", reply_count: 0, img_count: 0, votes: 1, hot: 0, ago: "1d" });
const API = {
  "/api/bootstrap": fixture("bootstrap.json"),
  "/api/feed": fixture("feed.json"),
  "/api/records": fixture("records.json"),
  "/api/records/facets": fixture("facets.json"),
  [`/api/records/${ID}`]: record,
  [`/api/records/${ID}/comments`]: { comments: [] },
  "/api/boards/uap/threads": { board: {}, threads: [thread("t1", "First"), thread("t2", "Second")] },
  "/api/shorts": { total: 1, shorts: [{ id: "S-1", title: "A clip", clip: "/none.mp4", thumb: null, likes: 0, liked: false, comments: 1 }] },
  "/api/records/S-1/comments": { comments: [{ id: "c1", body: "a balloon", ago: "1d", votes: 0, handleShow: "anon" }] },
};

let server, origin, browser;
before(async () => {
  server = createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.startsWith("/api/")) {
      res.writeHead(API[p] && req.method === "GET" ? 200 : 404, { "content-type": "application/json" });
      return res.end(JSON.stringify(API[p] ?? { error: "no fixture" }));
    }
    const file = extname(p) && existsSync(join(DIST, p)) ? join(DIST, p) : join(DIST, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, path, { theme = "dark", accent = "phosphor", width = 320 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 700 }, reducedMotion: "reduce", serviceWorkers: "block" });
  t.after(() => ctx.close());
  await ctx.addInitScript((s) => localStorage.setItem("ufo_theme", JSON.stringify(s)), { theme, accent, scanlines: true, textScale: 100 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.route((u) => u.origin !== origin, (r) => r.abort());
  await page.goto(origin + path);
  await page.waitForFunction(([th, ac]) => document.documentElement.dataset.theme === th && (document.documentElement.dataset.accent ?? "phosphor") === ac, [theme, accent]);
  return page;
}

// Every modal: how to reach it, and its opener.
const DOC = `/doc/${ID}`;
const MODALS = {
  cite: { path: DOC, name: "Cite this record", opener: (p) => p.getByRole("button", { name: "Cite this record" }) },
  composer: { path: "/board/uap", name: "new thread", opener: (p) => p.getByRole("button", { name: /start a new thread/i }) },
  viewer: { path: DOC, name: /./, opener: (p) => p.getByRole("button", { name: /open IMG/i }) },
  comments: { path: "/shorts/S-1", name: "Comments", opener: (p) => p.getByRole("button", { name: "Comments", exact: true }) },
};
async function openModal(t, key, opts) {
  const m = MODALS[key];
  const page = await open(t, m.path, opts);
  const opener = m.opener(page);
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: m.name });
  await dialog.waitFor();
  return { page, opener, dialog };
}
const inDialog = (page) => page.evaluate(() => !!document.activeElement?.closest("dialog"));

describe("kit controls", { concurrency: 4 }, () => {
test("no hand-made dialog, switch or tab markup in src/", () => {
  const src = join(WEB, "src");
  const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith(".tsx") && !f.startsWith("tests"));
  assert.ok(files.length > 50, "the scan is broken");
  const bad = files.filter((f) => /role=["'{]+(dialog|alertdialog|switch|tablist|tab|tooltip)["'}]/.test(readFileSync(join(src, f), "utf8")));
  // components/ViewTabs asks the kit TabList for its tabs pattern with role="tablist"
  assert.deepEqual(bad, ["components/ViewTabs.tsx"]);
});

for (const key of Object.keys(MODALS)) {
  test(`${key}: focus starts inside, Tab and Shift+Tab stay, Escape closes only it and returns focus`, async (t) => {
    const { page, opener, dialog } = await openModal(t, key);
    const url = page.url();
    assert.ok(await inDialog(page), "focus did not move in");
    for (const k of ["Tab", "Shift+Tab"])
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press(k);
        assert.ok(await inDialog(page), `${k} ${i + 1} left the dialog`);
      }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page scrolls sideways");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.equal(page.url(), url, "Escape left the page");
    await page.waitForFunction((el) => document.activeElement === el, await opener.elementHandle());
    assert.deepEqual(page.errors, []);
  });

  for (const theme of ["dark", "light"])
    test(`${key}, ${theme}: fits 320px and keeps the app's typeface and dim`, async (t) => {
      const { page, dialog } = await openModal(t, key, { theme });
      await page.waitForTimeout(400);
      const look = await dialog.evaluate((d) => {
        const box = (e) => e.getBoundingClientRect();
        const cut = [...d.querySelectorAll("button,input,textarea,pre,h2")].filter((e) => box(e).width && !e.closest("[data-scroll]") && (box(e).left < 0 || box(e).right > innerWidth + 0.5 || box(e).bottom > innerHeight + 0.5)).map((e) => e.outerHTML.slice(0, 90));
        const r = box(d);
        return { cut, size: [r.x, r.y, r.width, r.height], bg: getComputedStyle(d).backgroundColor, font: getComputedStyle(d).fontFamily === getComputedStyle(document.body).fontFamily, backdrop: getComputedStyle(d, "::backdrop").backgroundColor };
      });
      assert.deepEqual(look, { cut: [], size: [0, 0, 320, 700], bg: "rgba(0, 0, 0, 0)", font: true, backdrop: "rgba(0, 0, 0, 0)" });
    });
}

test("cite: a tap on the dim closes it, a tap inside does not", async (t) => {
  const { page, dialog } = await openModal(t, "cite");
  await dialog.getByRole("heading").click();
  assert.ok(await dialog.isVisible());
  await page.mouse.click(160, 6);
  await dialog.waitFor({ state: "detached" });
});

test("composer: the toast shows over it, and the draft outlives a close", async (t) => {
  const { page, opener, dialog } = await openModal(t, "composer");
  await dialog.getByRole("button", { name: "POST" }).click();
  const toast = page.getByText("Say something first");
  const b = await toast.boundingBox();
  assert.ok(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-toast]"), [b.x + b.width / 2, b.y + b.height / 2]), "something covers the toast");
  await dialog.getByPlaceholder(/Say your piece/).fill("three lights");
  await page.mouse.click(160, 6);
  await dialog.waitFor({ state: "detached" });
  await opener.click();
  assert.equal(await dialog.getByPlaceholder(/Say your piece/).inputValue(), "three lights");
  await page.goBack();
  await dialog.waitFor({ state: "detached" });
  assert.match(page.url(), /\/board\/uap$/);
});

test("composer: if its code cannot load, the page says so and stays usable", async (t) => {
  const page = await open(t, "/boards");
  await page.route(/\/assets\/Composer-/, (r) => r.abort());
  await page.evaluate(() => history.pushState({}, "", "/board/uap"));
  await page.reload();
  const opener = MODALS.composer.opener(page);
  await opener.click();
  await page.getByText(/Could not open/).waitFor();
  assert.ok(await opener.isVisible());
  assert.match(page.url(), /\/board\/uap$/);
});

test("comments → composer: the second modal takes focus, Escape closes one at a time", async (t) => {
  const { page, dialog } = await openModal(t, "comments");
  await dialog.getByRole("button", { name: /add a comment/i }).press("Enter");
  const composer = page.getByRole("dialog", { name: "add a comment" });
  await composer.waitFor();
  await composer.getByPlaceholder(/Say your piece/).fill("a balloon");
  await page.keyboard.press("Escape");
  await composer.waitFor({ state: "detached" });
  assert.ok(await dialog.isVisible());
  await page.waitForFunction(() => /add a comment/i.test(document.activeElement?.textContent ?? ""));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.match(page.url(), /\/shorts\/S-1$/);
});

test("viewer: the magnifier bubble shows over the picture", async (t) => {
  const page = await open(t, DOC, { width: 1024 });
  await page.getByRole("button", { name: /open IMG/i }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await page.mouse.move(500, 350);
  await page.mouse.move(512, 360);
  await page.waitForFunction(() => document.querySelector("dialog div.fixed.rounded-full"));
});

const TABS = {
  board: { path: "/board/uap", list: "sort threads", first: "hot", next: "new" },
  leaderboard: { path: "/leaderboard", list: /leaderboard/i, first: "This week", next: "This month" },
  cite: { path: DOC, list: "Citation format", first: "APA", next: "Chicago" },
};
for (const [key, c] of Object.entries(TABS))
  for (const theme of ["dark", "light"])
    test(`${key} tabs, ${theme}: one Tab stop, arrows move, Enter picks, the accent paints the choice`, async (t) => {
      const page = key === "cite" ? (await openModal(t, "cite", { theme, accent: "violet" })).page : await open(t, c.path, { theme, accent: "violet" });
      const list = page.getByRole("tablist", { name: c.list });
      const tab = (name) => list.getByRole("tab", { name, exact: true });
      await tab(c.first).click();
      assert.equal(await list.locator('[tabindex="0"]').count(), 1);
      await page.keyboard.press("ArrowRight");
      assert.ok(await tab(c.next).evaluate((e) => e === document.activeElement), "→ did not move");
      await page.keyboard.press("Enter");
      await list.getByRole("tab", { name: c.next, exact: true, selected: true }).waitFor(); // ?sort= lands a beat later
      assert.equal(await tab(c.first).getAttribute("aria-selected"), "false");
      await page.keyboard.press("Home");
      assert.ok(await tab(c.first).evaluate((e) => e === document.activeElement), "Home did not move");
      const panel = page.locator(`[id="${await tab(c.next).getAttribute("aria-controls")}"]`);
      assert.equal(await panel.getAttribute("role"), "tabpanel");
      await page.waitForTimeout(250);
      const look = await tab(c.next).evaluate((e) => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--signal)";
        const s = getComputedStyle(e);
        const r = e.parentElement.getBoundingClientRect();
        return { signal: getComputedStyle(probe).color, paint: [s.color, s.borderTopColor, s.backgroundColor], fits: r.left >= 0 && r.right <= innerWidth, text: e.innerText.toLowerCase() };
      });
      assert.ok(look.paint.includes(look.signal), `no accent: ${JSON.stringify(look)}`);
      assert.ok(look.fits);
      assert.equal(look.text, c.next.toLowerCase(), "the label shows twice");
    });

test("help panel: hover shows it, Escape hides it without leaving the file, a click pins it", async (t) => {
  const page = await open(t, DOC, { width: 1024 });
  const url = page.url();
  await page.getByRole("button", { name: /adjust/i }).click();
  const btn = page.getByRole("button", { name: "How to use the media tools" });
  const panel = page.getByRole("group", { name: "How to use the media tools" });
  await btn.hover();
  await panel.waitFor();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.equal(page.url(), url, "Escape left the file");
  await page.mouse.move(5, 5);
  await btn.click();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(300);
  assert.ok(await panel.isVisible(), "the click did not pin it");
  await page.mouse.click(5, 5);
  await panel.waitFor({ state: "hidden" });
});
});
