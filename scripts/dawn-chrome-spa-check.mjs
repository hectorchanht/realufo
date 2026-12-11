#!/usr/bin/env node
// Seam check on the BUILT app: the served shell must carry the shared Dawn chrome
// style region verbatim and the JS bundle must render the shared footer (fleet band
// + legal line) — the exact check `dawn-chrome.mjs live` runs on the deployed app.
// The component is fetched from https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs
// (never vendored).   node scripts/dawn-chrome-spa-check.mjs [distDir=dist] [shell=index.html]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dist = path.resolve(process.argv[2] || 'dist');
const shell = process.argv[3] || 'index.html';
const SRC = 'https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs';
const res = await fetch(SRC, { headers: { 'cache-control': 'no-cache', 'user-agent': 'dawn-chrome-check' } });
if (!res.ok) { console.error(`dawn-chrome-spa: cannot fetch ${SRC} (HTTP ${res.status})`); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-chrome-'));
fs.writeFileSync(path.join(tmp, 'dawn-chrome.mjs'), await res.text());
const { checkSpa } = await import(path.join(tmp, 'dawn-chrome.mjs'));
fs.rmSync(tmp, { recursive: true, force: true });
const html = fs.readFileSync(path.join(dist, shell), 'utf8');
const src = (/<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html) || [])[1];
if (!src) { console.error(`dawn-chrome-spa: no module bundle in ${shell}`); process.exit(1); }
const bundle = fs.readFileSync(path.join(dist, src.replace(/^\//, '')), 'utf8');
const errs = checkSpa(html, bundle);
for (const e of errs) console.log(`DRIFT ${shell} — ${e}`);
console.log(errs.length ? 'dawn-chrome-spa: DRIFT FOUND' : 'dawn-chrome-spa: OK (built shell + bundle)');
process.exit(errs.length ? 1 : 0);
