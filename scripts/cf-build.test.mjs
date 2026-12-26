// node --test scripts/cf-build.test.mjs (stdlib only; a fake pnpm records its calls)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function run({ ci, dist, pnpmExit = 0 }) {
  const dir = mkdtempSync(join(tmpdir(), "cf-build-"));
  try {
    writeFileSync(join(dir, "pnpm"), `#!/bin/sh\necho "$@" >> calls\nexit ${pnpmExit}\n`);
    chmodSync(join(dir, "pnpm"), 0o755);
    if (dist) {
      mkdirSync(join(dir, "web/dist"), { recursive: true });
      writeFileSync(join(dir, "web/dist/index.html"), "");
    }
    const env = { ...process.env, PATH: dir + delimiter + process.env.PATH };
    delete env.WORKERS_CI;
    if (ci) env.WORKERS_CI = "1";
    const { status } = spawnSync(process.execPath, [join(here, "cf-build.mjs")], { cwd: dir, env });
    const calls = existsSync(join(dir, "calls")) ? readFileSync(join(dir, "calls"), "utf8").trim().split("\n") : [];
    return { status, calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("Workers Builds without web/dist: installs and builds web", () => {
  assert.deepEqual(run({ ci: true }), { status: 0, calls: ["-C web install --frozen-lockfile", "-C web build"] });
});
test("Workers Builds with web/dist already built: does not build twice", () => {
  assert.deepEqual(run({ ci: true, dist: true }), { status: 0, calls: [] });
});
test("outside Workers Builds: does nothing", () => {
  assert.deepEqual(run({}), { status: 0, calls: [] });
});
test("a failed web build fails the command", () => {
  assert.notEqual(run({ ci: true, pnpmExit: 1 }).status, 0);
});
test("wrangler.jsonc runs it, and previews get no production bindings", () => {
  const cfg = readFileSync(join(here, "../wrangler.jsonc"), "utf8");
  assert.match(cfg, /^\s*"build": \{ "command": "node scripts\/cf-build\.mjs" \},$/m);
  assert.match(cfg, /^\s*"previews": \{\},$/m);
});
