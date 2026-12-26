// wrangler.jsonc build.command: wrangler runs this before it bundles the Worker.
// Cloudflare Workers Builds starts two builds per main push. The production one builds
// web/dist itself; the preview one goes straight to `wrangler preview`, which fails because
// web/dist is gitignored. So: inside Workers Builds, build web/dist when it is missing.
// Anywhere else this does nothing.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (process.env.WORKERS_CI && !existsSync("web/dist/index.html")) {
  const pnpm = (...args) => execFileSync("pnpm", args, { stdio: "inherit" });
  pnpm("-C", "web", "install", "--frozen-lockfile");
  pnpm("-C", "web", "build");
}
