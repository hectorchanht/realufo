#!/usr/bin/env node
// Read a live page as a reader sees it (rendered at 320 px), after a deploy.
// curl is not enough: pre-rendered HTML can be up to an hour old (PAGE_TTL).
//
// Usage: CHROME_PATH=<chrome> node scripts/read-live.mjs /pursue "First tranche text" [--absent "Release \d"] [--shot out.png]
// Exit 0 = the text is on the page and the --absent pattern is not.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals: [path, want] } = parseArgs({ allowPositionals: true, options: { absent: { type: "string" }, shot: { type: "string" } } });
if (!path || !want || !process.env.CHROME_PATH) { console.error("need CHROME_PATH, a path and the text to find"); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), "realufo-read-live-"));
const port = 9800 + Math.floor(Math.random() * 190);
const chrome = spawn(process.env.CHROME_PATH, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
let code = 1;
try {
  let tab;
  for (let i = 0; i < 150 && !tab; i++)
    tab = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json(), () => new Promise((r) => setTimeout(r, 200)));
  if (!tab) throw new Error("Chrome did not start within 30 s");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const read = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 700, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: new URL(path, "https://realufo.org").href });
  let text = "", found = false, banned = null;
  for (let i = 0; i < 40; i++) { // up to 20 s: React replaces the pre-rendered body
    await new Promise((r) => setTimeout(r, 500));
    text = (await read("document.querySelector('nav') ? document.body.innerText : ''")) ?? "";
    found = text.includes(want);
    banned = values.absent ? text.match(new RegExp(values.absent, "i")) : null;
    if (found && !banned) break;
  }
  if (values.shot) writeFileSync(values.shot, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  console.log(`${found ? "FOUND" : "MISSING"}  "${want}"`);
  if (values.absent) console.log(banned ? `PRESENT  "${banned[0]}" (must be absent)` : `ABSENT  /${values.absent}/`);
  console.log(`bundle ${await read("[...document.scripts].map(s=>s.src).find(s=>/index-/.test(s))")}, width ${await read("document.documentElement.scrollWidth")}`);
  code = found && !banned ? 0 : 1;
} finally {
  const gone = new Promise((r) => chrome.once("exit", r));
  chrome.kill(); await gone;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(code);
