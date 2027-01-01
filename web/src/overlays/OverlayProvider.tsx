// Global overlay state: Composer (comment/reply/new-thread sheet), MediaViewer
// (doc/video/placeholder full-bleed viewer), and Toast (transient status line). NONE of these are routes —
// screens (Tasks 17-23) reach them via `useOverlay()`, and `<OverlayHost/>`
// renders whichever is active as a fixed-position layer above the whole app.
//
// Wiring: OverlayProvider wraps RouterProvider (App.tsx), but OverlayHost is
// mounted INSIDE the router tree (in AppShell), because the Composer calls
// useNavigate() and therefore needs a <Router> ancestor — hosting the overlays
// as a RouterProvider *sibling* crashed the app on composer open. The overlays
// are fixed-position, so being inside AppShell doesn't clip them.
//
// Ported from realufo-handoff/RealUFO.dc.html's single-component prototype:
// state fields `composer`/`viewer`/`toast` (lines 472-474), the
// open/close actions (lines 487-497), and the 1900ms toast auto-dismiss
// (line 495: `setTimeout(()=>this.setState({toast:null}),1900)`).
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTopModal } from "../lib/topModal";
import { Toast, type ToastAction } from "./Toast";
import { outboxMessage, type OutboxEvent } from "../lib/outbox";

export type ComposerMode = "comment" | "reply" | "newThread";

export interface ComposerOpts {
  mode: ComposerMode;
  /** Comment target for mode==='comment' (POST /api/records/:id/comments). */
  recordId?: string;
  /** Reply target for mode==='reply' (POST /api/threads/:id/posts). */
  threadId?: string;
  /** "file a thread about this record" — echoed as source_record_id on submit. */
  sourceRecordId?: string;
  /** Comment target for a cold case (mode==='comment') / thread back-ref to a case. */
  caseSlug?: string;
  /** "REFERENCING FILE" chip label (prototype line 421's `composer.refLabel`). */
  refLabel?: string;
  /** Pre-fills the body textarea (the "promote a comment to its own thread" flow). */
  presetBody?: string;
  /** Pre-attaches an image (e.g. a captured video frame). */
  presetImage?: File;
  /** Pre-attaches an already-uploaded image (a promoted comment's); newThread only. */
  presetImageUrl?: string;
  /** Pre-fills the thread-title input (mode==='newThread' only). */
  presetTitle?: string;
  /** Target board for mode==='newThread'; Composer falls back to 'uap' on submit. */
  boardId?: string;
}

/** Unsent composer text, kept per composer target for the app session. */
export interface ComposerDraft {
  body: string;
  title: string;
}

export type ViewerKind = "doc" | "video" | "image" | "placeholder";

export interface ViewerOpts {
  kind: ViewerKind;
  url?: string;
  label?: string;
  /** Image: the doc panel's CSS filter, carried into the viewer. */
  filter?: string;
  /** Image: lens magnification when the panel's lens is on (keeps it on in the viewer). */
  lensMag?: number;
}

interface OverlayState {
  composer: ComposerOpts | null;
  viewer: ViewerOpts | null;
  toastMsg: string | null;
  toastAction: ToastAction | null;
}

export interface OverlayContextValue extends OverlayState {
  openComposer: (opts: ComposerOpts) => void;
  closeComposer: () => void;
  openViewer: (opts: ViewerOpts) => void;
  closeViewer: () => void;
  toast: (message: string, action?: ToastAction) => void;
  drafts: Map<string, ComposerDraft>;
}

const OverlayContext = createContext<OverlayContextValue | null>(null);

// prototype line 495: `setTimeout(()=>this.setState({toast:null}),1900)`.
const TOAST_MS = 1900;

// Browser/OS Back closes the open overlay instead of leaving the page: opening
// pushes a same-URL history entry flagged `overlay`, Back pops it (popstate ->
// close), and closing from the UI pops it ourselves. At most one overlay is open
// at a time, so one entry is enough. Composer's new-thread submit REPLACES this
// entry with the new thread (navigate replace) so Back from there skips it.
function pushOverlayEntry() {
  if (!window.history.state?.overlay) window.history.pushState({ ...window.history.state, overlay: true }, "");
}
function popOverlayEntry() {
  if (window.history.state?.overlay) window.history.back();
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OverlayState>({
    composer: null,
    viewer: null,
    toastMsg: null,
    toastAction: null,
  });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drafts = useRef(new Map<string, ComposerDraft>()).current;

  useEffect(() => {
    const onPop = () => {
      if (!window.history.state?.overlay) setState((s) => ({ ...s, composer: null, viewer: null }));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openComposer = useCallback((opts: ComposerOpts) => {
    pushOverlayEntry();
    setState((s) => ({ ...s, composer: opts }));
  }, []);
  const closeComposer = useCallback(() => {
    popOverlayEntry();
    setState((s) => ({ ...s, composer: null }));
  }, []);
  const openViewer = useCallback((opts: ViewerOpts) => {
    pushOverlayEntry();
    setState((s) => ({ ...s, viewer: opts }));
  }, []);
  const closeViewer = useCallback(() => {
    popOverlayEntry();
    setState((s) => ({ ...s, viewer: null }));
  }, []);
  const toast = useCallback((message: string, action?: ToastAction) => {
    setState((s) => ({ ...s, toastMsg: message, toastAction: action ?? null }));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setState((s) => ({ ...s, toastMsg: null, toastAction: null }));
    }, action ? 8000 : TOAST_MS);
  }, []);

  const value = useMemo<OverlayContextValue>(
    () => ({
      ...state,
      openComposer,
      closeComposer,
      openViewer,
      closeViewer,
      toast,
      drafts,
    }),
    [state, openComposer, closeComposer, openViewer, closeViewer, toast, drafts],
  );

  return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>;
}

export function useOverlay(): OverlayContextValue {
  const ctx = useContext(OverlayContext);
  if (!ctx) {
    throw new Error("useOverlay must be used within an OverlayProvider");
  }
  return ctx;
}

// Both overlays open on a tap, so they (and the kit Dialog under them) stay out of
// the first download: fetched once the page has settled, or on the tap itself.
const loadComposer = () => import("./Composer");
const loadViewer = () => import("./MediaViewer");
const PRELOAD_MS = 1500;

// The chunk would not load (offline, or a deploy replaced it): say so, keep the page.
function LoadFailed() {
  const { closeComposer, closeViewer, composer, toast } = useOverlay();
  useEffect(() => {
    toast("Could not open — check your connection and reload");
    (composer ? closeComposer : closeViewer)();
    // once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
const failed = () => ({ default: LoadFailed });
const Composer = lazy(() => loadComposer().catch(failed));
const MediaViewer = lazy(() => loadViewer().catch(failed));

/**
 * Renders whichever overlay is currently active (at most one of
 * Composer/MediaViewer at a time — mirrors the prototype's
 * mutually-exclusive `sc-if`s) plus the Toast. Mount once, INSIDE the router
 * tree (AppShell) so the Composer's useNavigate() has a <Router> ancestor.
 */
export function OverlayHost() {
  const { composer, viewer, toastMsg, toastAction, toast } = useOverlay();
  const top = useTopModal();

  useEffect(() => {
    const t = setTimeout(() => {
      loadComposer().catch(() => {});
      loadViewer().catch(() => {});
    }, PRELOAD_MS);
    return () => clearTimeout(t);
  }, []);

  // Offline outbox (lib/outbox.ts): "saved offline" and "N sent / couldn't post" toasts.
  useEffect(() => {
    const on = (e: Event) => toast(outboxMessage((e as CustomEvent<OutboxEvent>).detail));
    window.addEventListener("outbox", on);
    return () => window.removeEventListener("outbox", on);
  }, [toast]);

  return (
    <>
      <Suspense fallback={null}>
        {composer && <Composer />}
        {viewer && <MediaViewer />}
      </Suspense>
      {/* A modal covers and disables the page's toast, so an open one shows it itself. The page's
          live region stays mounted: a message sent as the modal closes is still announced. */}
      <Toast message={top ? null : toastMsg} action={toastAction} />
      {top && createPortal(<Toast message={toastMsg} action={toastAction} />, top)}
    </>
  );
}

export default OverlayProvider;
