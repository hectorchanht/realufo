import { autoUpdate, flip, offset, shift, size, useFloating, type Placement } from "@floating-ui/react";

const EDGE = 8; // px kept clear between a popup and the edge of the view

/**
 * The one way a popup hangs on its trigger (conv-696): just off it, on the other
 * side if there is no room, slid sideways to stay in the view, and followed while
 * the page scrolls or resizes. Fixed, so a scrolling row around it cannot cut it off.
 *
 * Put `refs.setReference` on the trigger; `refs.setFloating` and `style` on the popup.
 * `--avail-h` on the popup is the height it may take there: cap a long one with it.
 * Opening and closing stay with the caller (useDismiss for a tap outside and Escape).
 */
export function useAnchored(placement: Placement, gap = 8) {
  const { refs, floatingStyles } = useFloating<HTMLElement>({
    placement,
    strategy: "fixed",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(gap),
      flip({ padding: EDGE }),
      shift({ padding: EDGE }),
      size({
        padding: EDGE,
        apply: ({ availableHeight, elements }) =>
          elements.floating.style.setProperty("--avail-h", `${Math.max(120, Math.floor(availableHeight))}px`),
      }),
    ],
  });
  return { refs, style: floatingStyles };
}
