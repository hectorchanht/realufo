// T28 "slow buttons show a spinner" (Dawn-App-Playbook §E) — repo-side seam.
// Every async click handler under web/src must either live in a file that binds
// a pending state (disabled + spinner/aria-busy/isPending) or carry
// `design-lint: skip T28 — local: <reason>` on its onClick line. The skip is
// only honest for local work, so the shared share helper must never hit the
// network: if someone makes it fetch, the skipped buttons need a real spinner.
import { describe, expect, it, vi } from "vitest";
import { shareLink } from "../lib/shareLink";

// Every .tsx source outside tests, as raw text (Vite glob; no node fs in app types).
const SOURCES = import.meta.glob(["../**/*.tsx", "!../tests/**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const PENDING = /aria-busy|[Ss]pinner|isLoading|\bloading\b|\bpending\b|isPending|\bbusy\b|submitting|saving|useFormStatus|useTransition/;
const DISABLED = /disabled|isDisabled/;
const SKIP = /design-lint:\s*skip T28 — local: \S/;

function asyncClickLines(src: string): number[] {
  const lines = src.split("\n");
  const out: number[] = [];
  lines.forEach((line, i) => {
    const m = /onClick=\{(?:\/\*.*?\*\/\s*)?(async\b|([A-Za-z_$][\w$]*)\s*\})/.exec(line);
    if (!m) return;
    const name = m[2];
    const isAsync = !!m[1]?.startsWith("async") ||
      (!!name && new RegExp(`async\\s+function\\s+${name}\\b|\\b${name}\\s*=\\s*async\\b`).test(src));
    if (isAsync) out.push(i);
  });
  return out;
}

describe("T28 slow buttons", () => {
  it("every async click handler has a pending state or a local-skip reason", () => {
    const bad: string[] = [];
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
    for (const [f, src] of Object.entries(SOURCES)) {
      const lines = src.split("\n");
      const guarded = PENDING.test(src) && DISABLED.test(src);
      for (const i of asyncClickLines(src)) {
        if (SKIP.test(lines[i])) continue;
        if (!guarded) bad.push(`${f.replace(/^\.\.\//, "")}:${i + 1}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the detector sees an unguarded async handler (self-check)", () => {
    expect(asyncClickLines("<b onClick={async () => go()} />")).toEqual([0]);
    expect(asyncClickLines("async function go() {}\n<b onClick={go} />")).toEqual([1]);
  });

  it("shareLink (behind the skipped share buttons) stays local: no network", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(shareLink("t", "/doc/X")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledOnce();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
