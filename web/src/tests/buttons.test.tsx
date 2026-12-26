// One shared button source (index.css `.btn`), and no reset that hides it (canon conv-676 / conv-677).
import { fireEvent, render, screen } from "@testing-library/react";
import { Sun } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Fader } from "../components/console/Fader";

// Raw text through Vite: the web tsconfig has no node types (`tsc -b` runs in the deploy build).
const RAW = import.meta.glob(["../{components,overlays,screens}/**/*.tsx", "../index.css", "../theme/theme.css"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const read = (f: string) => RAW[`../${f}`];
const css = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "");

describe("shared buttons", () => {
  // A plain `:not([data-astryx-theme] button)` scores (0,1,2) and beats every one-class rule, so
  // `border`, `bg-*`, `text-*` and `.btn` all did nothing on a <button>. `:where()` scores 0.
  it("the button reset stays weaker than a single class", () => {
    const sel = css("theme/theme.css").match(/(?:^|\})\s*(button[^{,]*)\{/)?.[1].trim();
    expect(sel).toBeTruthy();
    const scored = sel!.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "");
    expect(scored).toBe("button");
    expect(sel).toContain("[data-astryx-theme] button"); // Astryx buttons keep their own look
  });

  // Same trap on links, plus an order one: preflight's `a { color: inherit }` has the weight of a bare
  // `a` and comes after theme.css, so a weak reset there would leave plain links without a colour.
  it("the link reset stays weaker than a single class and comes after preflight", () => {
    expect(css("theme/theme.css")).not.toMatch(/(?:^|[},])\s*a(?![\w-])[^{}]*\{/);
    const base = css("index.css").match(/@layer base \{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1] ?? "";
    const sels = [...base.matchAll(/(?:^|\})\s*(a(?![\w-])[^{]*)\{/g)].map((m) => m[1].trim());
    expect(sels).toHaveLength(2); // the link and its hover
    for (const sel of sels) {
      expect(sel.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "")).toBe("a");
      expect(sel).toContain("[data-astryx-theme] a"); // Astryx links keep their own look
    }
  });

  it("every .btn-* class a component wears has a rule in index.css", () => {
    const rules = css("index.css");
    const sources = Object.entries(RAW).filter(([f]) => f.endsWith(".tsx")).map(([, s]) => s);
    const worn = new Set(sources.flatMap((s) => s.match(/(?<=["'`\s])btn(-[a-z]+)?(?=["'`\s])/g) ?? []));
    expect(worn.size).toBeGreaterThan(5);
    for (const c of worn) expect(rules, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`));
  });

  // `transform: scale()` on :active would drop the caller's -translate-y-1/2 and make the button jump under the finger
  it("pressing a button keeps its position", () => {
    expect(css("index.css").match(/\.btn:active \{([^}]*)\}/)?.[1]).toMatch(/@apply scale-/);
  });

  it.each([
    ["components/AppearanceSwitcher.tsx", 1],
    ["components/PollCard.tsx", 1],
    ["components/UploadThumb.tsx", 1],
    ["overlays/Composer.tsx", 8],
    ["overlays/MediaViewer.tsx", 1],
    ["overlays/Toast.tsx", 1],
    ["screens/Archive.tsx", 1],
    ["screens/Ask.tsx", 1],
    ["screens/AskShared.tsx", 1],
    ["screens/Board.tsx", 2],
    ["screens/Boards.tsx", 1],
    ["screens/Case.tsx", 1],
    ["screens/Clips.tsx", 2],
    ["screens/Doc.tsx", 7],
    ["screens/Leaderboard.tsx", 1],
    ["screens/Map.tsx", 1],
    ["screens/ModQueue.tsx", 3],
    ["screens/Shorts.tsx", 1],
    ["screens/Thread.tsx", 3],
    ["components/FullText.tsx", 1],
    ["components/ShortsRow.tsx", 1],
    ["components/TextSizer.tsx", 1],
    ["components/VerdictBar.tsx", 1],
    ["components/console/ClickWheel.tsx", 2],
    ["components/console/DjBody.tsx", 1],
    ["components/console/Fader.tsx", 1],
    ["components/console/Keyboard.tsx", 2],
  ])("%s takes its buttons from the shared source", (f, n) => {
    expect(read(f).match(/className=[{"`]+btn btn-/g) ?? []).toHaveLength(n);
  });
});

describe("Fader reset", () => {
  const setup = (value: number) => {
    const onReset = vi.fn();
    render(<Fader label="Brightness" Icon={Sun} value={value} onChange={() => {}} onReset={onReset} />);
    return onReset;
  };
  it("has a visible reset button, not only double-click", () => {
    const onReset = setup(140);
    fireEvent.click(screen.getByRole("button", { name: "Reset Brightness" }));
    expect(onReset).toHaveBeenCalledOnce();
    fireEvent.doubleClick(screen.getByRole("slider"));
    expect(onReset).toHaveBeenCalledTimes(2);
  });
  it("is disabled when there is nothing to reset", () => {
    setup(100);
    expect(screen.getByRole("button", { name: "Reset Brightness" })).toBeDisabled();
  });
});
