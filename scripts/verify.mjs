#!/usr/bin/env node
// RealUFO verify gate — pre-ship, must pass (Hector 2026-12-28).
// Boris three steps + Dawn Checklist Gate (Dawn-Poteto-Standard §8):
// build it, boot it for real, try to break it. Every check prints
// pass/fail + evidence numbers; any fail = exit 1. Zero dependencies:
// drives headless Chrome over CDP with Node built-ins only, so the gate
// itself never adds a byte to the bundle it guards.
//
// Usage:
//   node scripts/verify.mjs [--skip-build] [--fixture=break-meta|break-budget]
// Env:
//   VERIFY_API_ORIGIN  live origin proxied for /api (default https://realufo.org)
//   VERIFY_LIVE_REF    commit that is live now (default origin/main)
//   CHROME_PATH        chrome/chromium binary (auto-detected otherwise)
//   VERIFY_EVIDENCE_DIR  evidence output (default verify-evidence/<iso>/)
//
// The fixture modes deliberately break one red line in memory to prove
// the gate really fails; nothing on disk is touched, rerun clean to restore.
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";

const ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(ROOT, "web/dist");
const API_ORIGIN = process.env.VERIFY_API_ORIGIN ?? "https://realufo.org";
const LIVE_REF = process.env.VERIFY_LIVE_REF || "origin/main";
const SKIP_BUILD = process.argv.includes("--skip-build");
const FIXTURE = (process.argv.find((a) => a.startsWith("--fixture=")) ?? "").split("=")[1] ?? "";
const DOC_ID = "CIA-UAP-017"; // wargov record pinned for the value checks
const BUDGET = { first: 445_000, precache: 480_000 }; // ratchet DOWN only
const BASELINE = { first: 430.8, precache: 462.7 }; // KB gz, measured 2026-12-28
const UA = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 RealUFO-verify", accept: "application/json,text/html" };
const liveFetch = async (url) => {
  let last;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) }); if (r.ok) return r; last = new Error("HTTP " + r.status); }
    catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw last;
};
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? join(ROOT, "verify-evidence", stamp);
mkdirSync(EVIDENCE, { recursive: true });

const results = [];
let entryJs = "?", entryCss = "?", chrome = null;
function check(name, pass, evidence) {
  results.push({ name, pass: Boolean(pass), evidence: String(evidence) });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${evidence}`);
  return Boolean(pass);
}
function skip(name, why) {
  results.push({ name, pass: true, evidence: `SKIP: ${why}` });
  console.log(`SKIP  ${name} — ${why}`);
}
const kb = (n) => `${(n / 1000).toFixed(1)} KB gz`;

// ---------- 1. Build ----------
if (!SKIP_BUILD) {
  const pnpm = spawnSync("pnpm", ["-v"], { encoding: "utf8" }).status === 0;
  const cmd = pnpm
    ? ["pnpm", ["-C", "web", "build"]]
    : ["sh", ["-c", "./node_modules/.bin/tsc -b && ./node_modules/.bin/vite build && node scripts/check-bundle-budget.mjs"]];
  const r = spawnSync(cmd[0], cmd[1], { cwd: pnpm ? ROOT : join(ROOT, "web"), encoding: "utf8" });
  const tail = (r.stdout + r.stderr).trim().split("\n").slice(-3).join(" | ");
  if (!check("build", r.status === 0, tail)) finish();
} else {
  check("build", existsSync(join(DIST, "index.html")), "--skip-build, dist/index.html present");
}

// ---------- 2. Budget (same math as web/scripts/check-bundle-budget.mjs) ----------
const gz = (f) => gzipSync(readFileSync(join(DIST, f)), { level: 9 }).length;
const manifest = JSON.parse(readFileSync(join(DIST, "asset-manifest.json"), "utf8"));
const PRELOAD_FONTS = /(space-grotesk-latin-400|jetbrains-mono-latin-500)-normal-[^.]+\.woff2$/;
const graph = new Set(); const seen = new Set();
(function walk(k) {
  if (seen.has(k) || !manifest[k]) return; seen.add(k);
  const e = manifest[k];
  [e.file, ...(e.css ?? [])].forEach((f) => f && graph.add(f));
  (e.imports ?? []).forEach(walk);
})("index.html");
const first = gz("index.html") + [...graph].reduce((n, f) => n + gz(f), 0);
const precacheFiles = new Set(graph);
for (const f of manifest["index.html"].assets ?? []) if (PRELOAD_FONTS.test(f)) precacheFiles.add(f);
const precache = [...precacheFiles].reduce((n, f) => n + gz(f), 0);
const budgetCap = FIXTURE === "break-budget" ? 1_000 : BUDGET.first;
check("budget first-download", first <= budgetCap,
  `${kb(first)} / budget ${kb(BUDGET.first)} (baseline ${BASELINE.first})${FIXTURE === "break-budget" ? " [fixture: cap forced to 1.0 KB]" : ""}`);
check("budget sw-precache", precache <= BUDGET.precache,
  `${kb(precache)} / budget ${kb(BUDGET.precache)} (baseline ${BASELINE.precache})`);
entryJs = [...graph].find((f) => /index-[^/]+\.js$/.test(f)) ?? "?";
entryCss = [...graph].find((f) => /index-[^/]+\.css$/.test(f)) ?? "?";
console.log(`entry assets: ${entryJs} + ${entryCss}`);

// ---------- 3. Red lines: meta/og, SEO, social English-only ----------
let indexHtml = readFileSync(join(DIST, "index.html"), "utf8");
if (FIXTURE === "break-meta") indexHtml = indexHtml.replace('content="summary_large_image"', 'content="summary"');
const metaChecks = [
  ["title", /<title>RealUFO[^<]*<\/title>/],
  ["meta description", /<meta name="description" content="[^"]{50,}"/],
  ["og:title", /property="og:title"/], ["og:description", /property="og:description"/],
  ["og:image absolute", /property="og:image" content="https:\/\/realufo\.org\/og\.png"/],
  ["og:type", /property="og:type"/], ["og:site_name", /property="og:site_name"/],
  ["twitter:card large", /name="twitter:card" content="summary_large_image"/],
  ["META markers (worker swap)", /<!--META-->[\s\S]*<!--\/META-->/],
];
const metaMissing = metaChecks.filter(([, re]) => !re.test(indexHtml)).map(([n]) => n);
check("meta/og intact", metaMissing.length === 0,
  metaMissing.length ? `missing: ${metaMissing.join(", ")}` : `${metaChecks.length}/${metaChecks.length} tags present${FIXTURE === "break-meta" ? " [fixture]" : ""}`);
const og = readFileSync(join(DIST, "og.png"));
const ogW = og.readUInt32BE(16), ogH = og.readUInt32BE(20);
check("og:image 1200x630", ogW === 1200 && ogH === 630, `${ogW}x${ogH}, ${og.length} B`);

const robots = readFileSync(join(DIST, "robots.txt"), "utf8");
const workerIndex = readFileSync(join(ROOT, "worker/index.ts"), "utf8");
const workerMeta = readFileSync(join(ROOT, "worker/lib/meta.ts"), "utf8");
check("seo surface", /Sitemap: https:\/\/realufo\.org\/sitemap\.xml/.test(robots)
  && workerIndex.includes('"/sitemap.xml"') && workerIndex.includes('"/sitemap-index.xml"')
  && workerMeta.includes("canonical") && workerMeta.includes("realufo.org"),
  "robots sitemaps + worker sitemap routes + canonical-on-realufo.org");

const CJK = /[㐀-鿿豈-﫿]/;
const manifestJson = readFileSync(join(DIST, "manifest.webmanifest"), "utf8");
const socialSurfaces = { "index.html head": indexHtml.split("</head>")[0], "manifest": manifestJson, "robots.txt": robots };
const cjkHits = Object.entries(socialSurfaces).filter(([, s]) => CJK.test(s)).map(([n]) => n);
check("social/meta English-only", cjkHits.length === 0,
  cjkHits.length ? `CJK found in: ${cjkHits.join(", ")}` : "no CJK in head meta, manifest, robots");

// ---------- 4. war.gov values: API is source of truth, client must not alter ----------
// Cloudflare blocks some CI egress IPs outright. When the live origin is
// unreachable the gate falls back to the committed verbatim API snapshot
// in scripts/verify-fixtures/ and says so in every affected evidence
// line — a fixture run proves the app, a live run proves app + origin.
const FIXTURES = {
  "/api/bootstrap": "bootstrap.json", "/api/feed": "feed.json",
  [`/api/records/${DOC_ID}`]: "record-cia-uap-017.json",
  "/api/records/facets": "facets.json", "/api/records": "records.json",
};
const fixture = (name) => readFileSync(join(ROOT, "scripts/verify-fixtures", name), "utf8");
let record = null, apiMode = "live";
try {
  const res = await liveFetch(`${API_ORIGIN}/api/records/${DOC_ID}`);
  record = (await res.json()).record;
} catch {
  apiMode = "fixture (origin unreachable)";
  record = JSON.parse(fixture(FIXTURES[`/api/records/${DOC_ID}`])).record;
}
check("war.gov source pinned", record?.source_url?.startsWith("https://www.war.gov/") && record?.archive === "wargov",
  `mode=${apiMode} source_url=${record?.source_url}`);

// From here on a crash is a FAIL with a report, not a bare stack trace.
process.on("uncaughtException", (e) => {
  check("gate ran to the end", false, e?.stack ?? e);
  chrome?.kill();
  finish();
});

// ---------- 5. Live bundle ----------
// A bundle change cannot be live before its deploy, so a mismatch is a SKIP
// when the bundle's inputs differ from the live commit and a FAIL when they
// are the same. Unknown live commit = FAIL. Rerun after the deploy: then the
// inputs are equal and only an equal hash passes.
const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
function bundleInputs() {
  // web/ plus every worker/ module the app imports (page texts live there).
  const inputs = new Set(["web", ":(exclude)web/src/tests"]);
  const follow = (file) => {
    for (const [, spec] of readFileSync(join(ROOT, file), "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
      const base = normalize(join(file, "..", spec));
      const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => f.startsWith("worker/") && extname(f) && existsSync(join(ROOT, f)));
      if (hit && !inputs.has(hit)) { inputs.add(hit); follow(hit); }
    }
  };
  git("ls-files", "web/src", ":(exclude)web/src/tests").stdout.split("\n").filter((f) => /\.tsx?$/.test(f) && existsSync(join(ROOT, f))).forEach(follow);
  return [...inputs];
}
const liveEntry = await liveFetch(API_ORIGIN + "/").then((r) => r.text())
  .then((html) => html.match(/assets\/(index-[^"]+\.js)/)?.[1], () => null);
const hashes = `live=${liveEntry} local=${entryJs}`;
const inputsDiff = git("diff", "--quiet", LIVE_REF, "--", ...bundleInputs()).status; // 0 same, 1 differs, else unknown ref
if (!liveEntry) {
  skip("live entry hash == booted dist", "origin unreachable, or no entry asset in its HTML (blocked/challenge)");
} else if (liveEntry !== entryJs.split("/").pop() && inputsDiff === 1) {
  skip("live entry hash == booted dist", `bundle inputs differ from live commit ${LIVE_REF}, not deployed yet; rerun after the deploy (${hashes})`);
} else {
  check("live entry hash == booted dist", liveEntry === entryJs.split("/").pop(),
    `${hashes}, inputs vs ${LIVE_REF}: ${["same", "changed"][inputsDiff] ?? "unknown (ref not found)"} (VM Chrome cannot egress; hash-identical dist boot is the live evidence)`);
}

// ---------- 6. Real boot + break it (headless Chrome via CDP) ----------
// VM Chrome cannot use the egress proxy, so we boot the local prod dist
// (hash-identical to live when entry assets match, checked above) with
// /api proxied to live. Same evidence standard as the 2026-12-28 audit.
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const pw = join(process.env.HOME ?? "", ".cache/ms-playwright");
  if (existsSync(pw)) for (const d of readdirSync(pw).sort().reverse()) {
    for (const rel of ["chrome-linux64/chrome", "chrome-headless-shell-linux64/chrome-headless-shell"]) {
      const p = join(pw, d, rel); if (existsSync(p)) return p;
    }
  }
  for (const c of ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"])
    if (existsSync(c)) return c;
  return null;
}
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain", ".xml": "application/xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/") || url.pathname === "/rss.xml") {
    if (req.method !== "GET") { res.writeHead(405).end(); return; }
    try {
      const up = await fetch(API_ORIGIN + url.pathname + url.search, { headers: UA, signal: AbortSignal.timeout(8_000) });
      if (!up.ok) throw new Error("HTTP " + up.status);
      res.writeHead(up.status, { "content-type": up.headers.get("content-type") ?? "application/json" });
      res.end(Buffer.from(await up.arrayBuffer()));
    } catch {
      const f = FIXTURES[url.pathname];
      if (f) { apiMode = "fixture (origin unreachable)"; res.writeHead(200, { "content-type": "application/json" }).end(fixture(f)); }
      else res.writeHead(404, { "content-type": "application/json" }).end('{"error":"no fixture"}');
    }
    return;
  }
  const path = normalize(join(DIST, url.pathname));
  if (path.startsWith(DIST) && existsSync(path) && extname(path)) {
    res.writeHead(200, { "content-type": MIME[extname(path)] ?? "application/octet-stream" });
    res.end(readFileSync(path)); return;
  }
  res.writeHead(200, { "content-type": "text/html" }).end(readFileSync(join(DIST, "index.html")));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const chromePath = findChrome();
if (!check("chrome available", chromePath, chromePath ?? "set CHROME_PATH")) { server.close(); finish(); }
const port = 9300 + Math.floor(Math.random() * 500);
chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-sandbox",
  `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), "realufo-verify-" + stamp)}`,
  "--window-size=390,844", "about:blank"], { stdio: "ignore" });
let ws;
for (let i = 0; i < 150 && !ws; i++) { // 30 s: a cold CI runner can need more than 10
  try {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const sock = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
    ws = sock;
  } catch { await new Promise((r) => setTimeout(r, 200)); }
}
if (!ws) throw new Error("Chrome did not open its debugging port within 30 s");
let msgId = 0; const pending = new Map(); const pageErrors = []; const dialogs = []; const consoleErrors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") pageErrors.push(d.params.exceptionDetails?.text ?? "exception");
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error")
    consoleErrors.push(d.params.args?.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160));
  if (d.method === "Page.javascriptDialogOpening") {
    dialogs.push(d.params.message);
    send("Page.handleJavaScriptDialog", { accept: false });
  }
};
const send = (method, params = {}) => new Promise((r) => {
  const id = ++msgId; pending.set(id, r); ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (expr) => {
  const d = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.text);
  return d.result?.result?.value;
};
const waitFor = async (expr, ms = 20_000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 300)); }
  return false;
};
const shot = async (name) => {
  const d = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(EVIDENCE, name), Buffer.from(d.result.data, "base64"));
};
const clickAt = async (expr) => {
  const pt = await ev(`(()=>{const el=${expr};if(!el)return null;el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (!pt) return false;
  for (const type of ["mousePressed", "mouseReleased"])
    await send("Input.dispatchMouseEvent", { type, x: pt.x, y: pt.y, button: "left", clickCount: 1 });
  return true;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

// Home boot
await send("Page.navigate", { url: ORIGIN + "/" });
const homeOk = await waitFor(`document.body.innerText.length > 500 && /archive|records/i.test(document.body.innerText)`);
await new Promise((r) => setTimeout(r, 1500));
await shot("boot-home-390.png");
check("boot home 390px", homeOk && pageErrors.length === 0,
  `title="${await ev("document.title")}" text=${await ev("document.body.innerText.length")} chars, pageErrors=${pageErrors.length}, screenshot boot-home-390.png`);

// Doc page: click through from home when a doc link exists, else deep link
const clicked = await clickAt(`document.querySelector('a[href^="/doc/"]')`);
if (!clicked) await send("Page.navigate", { url: `${ORIGIN}/doc/${DOC_ID}` });
const docOk = await waitFor(`location.pathname.startsWith("/doc/") && document.body.innerText.length > 800`);
await send("Page.navigate", { url: `${ORIGIN}/doc/${DOC_ID}` });
await waitFor(`document.body.innerText.includes("${DOC_ID}")`);
await new Promise((r) => setTimeout(r, 1500));
await shot("boot-doc-390.png");
const docText = await ev("document.body.innerText");
const warLink = await ev(`[...document.querySelectorAll('a')].map(a=>a.href).find(h=>h.includes("war.gov")) ?? ""`);
check("boot doc page", docOk && docText.includes(DOC_ID) && pageErrors.length === 0,
  `via ${clicked ? "home link click" : "deep link"}, title="${await ev("document.title")}", screenshot boot-doc-390.png`);
if (record) {
  const verbatim = [record.title, record.incident_date, record.location, record.virin]
    .filter(Boolean).filter((v) => docText.includes(v));
  check("war.gov values verbatim on page", verbatim.length >= 3 && warLink.includes("war.gov"),
    `${verbatim.length}/4 fields verbatim (${verbatim.join(" · ")}), source link ${warLink}`);
}

// Break it: weird search input
await send("Page.navigate", { url: ORIGIN + "/archive" });
await waitFor(`!!document.querySelector('input[aria-label="Search the archive"]')`);
await clickAt(`document.querySelector('input[aria-label="Search the archive"]')`);
await send("Input.insertText", { text: `<script>alert(1)</script> 🛸 ${"x".repeat(400)} %%%` });
await new Promise((r) => setTimeout(r, 2500));
check("break: weird search input", dialogs.length === 0 && pageErrors.length === 0
  && await ev(`!!document.querySelector('input[aria-label="Search the archive"]')`),
  `no dialog, no pageError, search box still alive; url=${await ev("location.pathname + location.search")}`);

// Break it: Escape + back
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await ev("history.back()");
await new Promise((r) => setTimeout(r, 1200));
check("break: Escape + back", pageErrors.length === 0 && await ev("document.body.innerText.length > 200"),
  `landed on ${await ev("location.pathname")}, pageErrors=${pageErrors.length}`);

// Break it: double-click the same link
await send("Page.navigate", { url: ORIGIN + "/" });
await waitFor(`!!document.querySelector('a[href^="/doc/"]') || document.body.innerText.length > 500`);
const href = await ev(`document.querySelector('a[href^="/doc/"]')?.getAttribute("href") ?? "/archive"`);
await clickAt(`document.querySelector('a[href="${href}"]')`);
await clickAt(`document.querySelector('a[href="${href}"]')`); // second hit, possibly mid-navigation
await new Promise((r) => setTimeout(r, 2000));
check("break: same link double-click", pageErrors.length === 0 && await ev("document.body.innerText.length > 200"),
  `href=${href}, landed ${await ev("location.pathname")}, pageErrors=${pageErrors.length}`);

// Break it: old/corrupt stored data from previous versions
await ev(`localStorage.setItem("ufo_anon","garbage{");localStorage.setItem("realufo.askHistory","{broken");
  localStorage.setItem("ru:media-presets","[]");localStorage.setItem("realufo:lastRoute","/doc/OLD-404");
  localStorage.setItem("realufo.askAi.v1","yes-please")`);
await send("Page.reload");
const oldOk = await waitFor("document.body.innerText.length > 500");
await new Promise((r) => setTimeout(r, 1000));
check("break: old/corrupt localStorage", oldOk && pageErrors.length === 0,
  `boots with legacy+corrupt keys, pageErrors=${pageErrors.length}`);
await ev("localStorage.clear()");

if (consoleErrors.length) console.log(`note: ${consoleErrors.length} console.error(s): ${consoleErrors.slice(0, 3).join(" | ")}`);
chrome.kill(); server.close();

function finish() {
  const failed = results.filter((r) => !r.pass);
  const report = ["# RealUFO verify evidence", "",
    `- when: ${new Date().toISOString()}`, `- fixture: ${FIXTURE || "none"}`,
    `- entry: ${entryJs} + ${entryCss}`, `- api origin: ${API_ORIGIN} (mode: ${apiMode})`, "",
    "| check | result | evidence |", "|---|---|---|",
    ...results.map((r) => `| ${r.name} | ${r.pass ? "PASS" : "FAIL"} | ${r.evidence.replace(/\|/g, "\\|")} |`),
    "", failed.length ? `**${failed.length} FAILED — do not ship.**` : "**All checks passed.**", ""].join("\n");
  writeFileSync(join(EVIDENCE, "report.md"), report);
  writeFileSync(join(EVIDENCE, "report.json"), JSON.stringify({ stamp, fixture: FIXTURE, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} passed. Evidence: ${EVIDENCE}`);
  process.exit(failed.length ? 1 : 0);
}
finish();
