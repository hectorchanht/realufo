// Keeps a hiding nav bar on screen while KEYBOARD focus is inside it
// (AppBar, BottomTab, TopNav share this — one copy of the rule).
//
// Why not React's onFocusCapture/onBlurCapture: React synthetic events bubble
// through portals, so focusing a button in the portaled More sheet (text
// sizer A+/A-, Install, Upload ID…) counted as focus "inside" BottomTab. When
// the sheet unmounted with that button focused, the browser fired no blur, so
// the pin never cleared and the phone tab bar stopped auto-hiding for the rest
// of the visit (found by the 390px live check, 2026-12-20).
//
// Fix: native focusin/focusout on the bar's own DOM node (portal content is
// not a DOM descendant, so it never pins), and only :focus-visible focus pins
// — a finger tap that focuses a tab or the More button (Android Chrome does,
// iOS Safari doesn't) is not a keyboard user who needs the bar held open.
import { useEffect, useState, type RefObject } from "react";

function isKeyboardFocus(el: Element): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true; // engines without :focus-visible: keep the old a11y behaviour
  }
}

export function useNavFocusPin(ref: RefObject<HTMLElement | null>): boolean {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onIn = (e: FocusEvent) => setPinned(isKeyboardFocus(e.target as Element));
    const onOut = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) setPinned(false);
    };
    el.addEventListener("focusin", onIn);
    el.addEventListener("focusout", onOut);
    return () => {
      el.removeEventListener("focusin", onIn);
      el.removeEventListener("focusout", onOut);
    };
  }, [ref]);
  return pinned;
}
