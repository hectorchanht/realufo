// Open modals (components/Modal), latest last. Nothing outside the top one can be
// seen over it or used, so what floats above everything (the toast) has to
// render inside it. Apart from Modal so the page shell doesn't load the Dialog.
import { useSyncExternalStore } from "react";

let open: HTMLElement[] = [];
const listeners = new Set<() => void>();
function set(next: HTMLElement[]) {
  open = next;
  listeners.forEach((l) => l());
}

/** Puts an open modal on top; the returned function takes it off. */
export function pushModal(el: HTMLElement) {
  set([...open, el]);
  return () => set(open.filter((o) => o !== el));
}

/** The modal on top, or null. */
export const useTopModal = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => open.at(-1) ?? null,
  );
