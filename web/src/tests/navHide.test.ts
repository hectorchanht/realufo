// The nav-hide reducer is the seam between scroll position and the chrome's
// transform. Each case pins one clause of the reconciled spec: progressive
// hide by distance (Hector 2026-10-05/07) + the Dawn scroll-nav law
// (2026-11-17: natural-out, full reveal on a real scroll up).
import { describe, expect, it } from "vitest";
import { RANGE, TOLERANCE, TOP, initialNavHide, stepNavHide, type NavHideState } from "../lib/useHideOnScroll";

const run = (ys: number[], max = 10_000, s: NavHideState = initialNavHide(TOP)) => ys.reduce((acc, y) => stepNavHide(acc, y, max), s);

describe("stepNavHide", () => {
  it("hides in proportion to downward distance, not in one jump", () => {
    const half = run([TOP, TOP + RANGE / 2]);
    expect(half.progress).toBeCloseTo(0.5, 5);
    const quarter = run([TOP, TOP + RANGE / 4]);
    expect(quarter.progress).toBeCloseTo(0.25, 5);
    expect(run([TOP, TOP + RANGE]).progress).toBe(1);
  });

  it("slow 1px scrolls still move the bars (no dropped travel)", () => {
    const ys = Array.from({ length: RANGE / 2 + 1 }, (_, i) => TOP + i);
    expect(run(ys).progress).toBeCloseTo(0.5, 5);
  });

  it("clamps at fully hidden", () => {
    expect(run([TOP, TOP + RANGE * 5]).progress).toBe(1);
  });

  it("upward jitter under the tolerance changes nothing", () => {
    const s = run([TOP, 400, 400 - TOLERANCE]);
    expect(s.progress).toBe(1);
  });

  it("a real scroll up reveals FULLY at once, not proportionally", () => {
    const s = run([TOP, 400, 400 - TOLERANCE - 1]);
    expect(s.progress).toBe(0);
  });

  it("slow upward drags accumulate toward the reveal", () => {
    const s = run([TOP, 400, 398, 396, 394]);
    expect(s.progress).toBe(0);
  });

  it("scrolling down again after a reveal rides away with the content", () => {
    const s = run([TOP, 400, 300, 300 + RANGE / 2]);
    expect(s.progress).toBeCloseTo(0.5, 5);
  });

  it("a down move resets the upward accumulator", () => {
    const s = run([TOP, 400, 397, 450, 447]);
    expect(s.progress).toBe(1);
  });

  it("always fully shown near the top", () => {
    expect(run([TOP, 400, TOP - 1]).progress).toBe(0);
    expect(run([10, 30, 50], 10_000, initialNavHide()).progress).toBe(0);
  });

  it("rubber-band overshoot at either end is not travel", () => {
    const max = 1000;
    const atEnd = run([TOP, max], max);
    expect(stepNavHide(atEnd, max + 80, max).progress).toBe(atEnd.progress);
    // bouncing back from overshoot is clamped to max, so it isn't a scroll up
    expect(stepNavHide(stepNavHide(atEnd, max + 80, max), max, max).progress).toBe(1);
    expect(stepNavHide(initialNavHide(), -40).progress).toBe(0);
  });
});
