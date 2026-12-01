// Scroll-linked nav hide, reconciled with the Dawn scroll-nav law
// (Hector 2026-11-17, "natural-out / reveal-on-up", standing, all repos):
//
//  - Scrolling DOWN moves the bars out progressively, in proportion to scroll
//    distance (Hector 2026-10-05/07/08: no threshold + sudden slide). 0 = fully
//    shown, 1 = fully hidden; RANGE px of travel moves 0 -> 1, so the bars ride
//    away with the content, never on a timer or animation.
//  - Scrolling UP more than TOLERANCE px (accumulated, so slow drags count)
//    reveals them FULLY at once — the reader is signalling intent (jump page,
//    search). Less than TOLERANCE is jitter and changes nothing.
//  - Near the top (y < TOP) they are always fully shown.
//
// AppShell feeds the progress to AppBar/BottomTab (mobile) as partial
// translateY transforms and derives --bnav-y from it so sticky bottom bars
// follow the tab bar's visible height. Desktop TopNav never hides. The text
// size control lives inside the More menu (MoreMenu -> TextSizer), so it is
// part of the chrome and goes wherever the chrome goes.
//
// scrollTop is clamped to [0, max] so iOS rubber-band overshoot at either end
// doesn't read as travel. Progress changes under STEP are accumulated against
// the last *reported* value, not dropped, so slow scrolls still move the bars
// and React doesn't re-render on every pixel.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export const TOP = 56; // always show navs within this many px of the top
export const RANGE = 72; // px of downward travel that moves progress 0 -> 1
export const TOLERANCE = 5; // px of upward travel that triggers the full reveal
const STEP = 0.02; // don't re-render for progress changes smaller than this

export interface NavHide {
  /** 0 = navs fully shown, 1 = fully hidden; partial while scrolling down. */
  progress: number;
  /** True once progress has (essentially) reached 1. */
  hidden: boolean;
}

export interface NavHideState {
  progress: number;
  /** last clamped scrollTop seen */
  last: number;
  /** upward travel accumulated since the last downward move */
  up: number;
}

export const initialNavHide = (y = 0): NavHideState => ({ progress: 0, last: Math.max(0, y), up: 0 });

/** Pure reducer: the whole behaviour, so it can be tested without a DOM. */
export function stepNavHide(s: NavHideState, rawY: number, max = Infinity): NavHideState {
  const y = Math.min(Math.max(rawY, 0), Math.max(max, 0));
  const dy = y - s.last;
  if (y < TOP) return { progress: 0, last: y, up: 0 };
  if (dy > 0) return { progress: Math.min(1, s.progress + dy / RANGE), last: y, up: 0 };
  if (dy < 0) {
    const up = s.up - dy;
    return { progress: up > TOLERANCE ? 0 : s.progress, last: y, up };
  }
  return s;
}

export function useHideOnScroll(ref: RefObject<HTMLElement | null>, enabled: boolean, resetKey?: unknown): NavHide {
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);

  const apply = useCallback((p: number) => {
    if (p !== 0 && p !== 1 && Math.abs(p - progressRef.current) < STEP) return;
    if (p === progressRef.current) return;
    progressRef.current = p;
    setProgress(p);
  }, []);

  // New route = new content: bring the navs back.
  useEffect(() => {
    progressRef.current = 0;
    setProgress(0);
  }, [resetKey]);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    // resetKey: re-baseline on a new route (its scroll was just restored)
    let s = initialNavHide(el.scrollTop);
    const onScroll = () => {
      s = stepNavHide(s, el.scrollTop, el.scrollHeight - el.clientHeight);
      apply(s.progress);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [ref, enabled, resetKey, apply]);

  return { progress: enabled ? progress : 0, hidden: enabled && progress >= 0.999 };
}
