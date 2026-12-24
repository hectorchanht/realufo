// Comment / reply / new-thread composer sheet. Ported from
// realufo-handoff/RealUFO.dc.html lines 416-434 (markup) + 496-513
// (submitComposer state logic) + 638-649 (composer view-model, incl.
// `stanceOpts` and the `headline`/`asLabel` derivations).
//
// Local form state (body/stance/handle/threadTitle/img) lives in this
// component rather than in OverlayProvider — the prototype's `setComposer`
// patches a single global `composer` object, but since Composer only ever
// exists while `composer` opts are non-null (OverlayHost mounts/unmounts it
// on open/close), a fresh local useState per mount is equivalent and simpler.
//
// Drag-to-dismiss ports `sheetDown`/`sheetMove`/`sheetEnd` (prototype lines
// 523-525) verbatim (>110px downward drag closes, else it springs back) —
// the prototype's own composer markup has no separate drag handle, so a
// small grab-bar element is added here purely to host that pointer handling
// without stealing pointer capture from the header's close button or any
// input inside the sheet.
import { Button, IconButton, TextArea, TextInput } from "@astryxdesign/core";
import { ImagePlus, BellRing, X, Send, Minus, Heart, HelpCircle, Microscope, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import AstryxScope from "../components/AstryxScope";
import { useNavigate } from "react-router-dom";
import { appealModeration, useAddComment, useAddCaseComment, useCreateThread, useReply } from "../api/queries";
import { ApiError, QueuedError } from "../api/client";
import { moderationReasonOf, moderationStateOf, type ModTargetType, type ModerationNotice, type Stance } from "../api/types";
import { useOverlay, type ComposerMode } from "./OverlayProvider";
import { useLang } from "../lib/lang";
import { useModal } from "../lib/useModal";

type StanceValue = NonNullable<Stance>;

// prototype line 639: `[['neutral','Neutral','var(--dim)'], ...]`.
const STANCE_OPTS: Array<{ id: StanceValue; label: string; color: string; icon: typeof Minus }> = [
  { id: "neutral", label: "Neutral", color: "var(--dim)", icon: Minus },
  { id: "believer", label: "Believer", color: "var(--grn)", icon: Heart },
  { id: "skeptic", label: "Skeptic", color: "var(--amber)", icon: HelpCircle },
  { id: "analyst", label: "Analyst", color: "var(--cyan)", icon: Microscope },
];

// prototype line 644.
const HEADLINES: Record<ComposerMode, string> = {
  comment: "ADD A COMMENT",
  reply: "POST A REPLY",
  newThread: "NEW THREAD",
};

const DRAG_CLOSE_PX = 110; // prototype line 525: `if(d>110){...}`
const SHEET_TRANSITION = "transform .34s cubic-bezier(.32,.72,0,1)"; // prototype line 525

export function Composer() {
  const { composer, closeComposer: closeSheet, toast, drafts } = useOverlay();
  const navigate = useNavigate();
  const { t } = useLang();

  // Always called (never conditionally) so hook order stays stable across
  // renders — the empty-string fallback id is inert until .mutate() fires,
  // and only the branch matching `composer.mode` is ever invoked on submit.
  const addComment = useAddComment(composer?.recordId ?? "");
  const addCaseComment = useAddCaseComment(composer?.caseSlug ?? "");
  const reply = useReply(composer?.threadId ?? "");
  const createThread = useCreateThread();

  // Dismissing keeps the text: reopening the same composer (same target and
  // preset) restores it until the post goes through.
  const draftKey = composer
    ? [composer.mode, composer.recordId ?? composer.caseSlug ?? composer.threadId ?? composer.sourceRecordId ?? composer.boardId ?? "", composer.presetBody ?? ""].join("|")
    : "";
  const saved = drafts.get(draftKey);
  const [body, setBody] = useState(saved?.body ?? composer?.presetBody ?? "");
  const [stance, setStance] = useState<StanceValue>("neutral");
  const [handle, setHandle] = useState("");
  // Reply-notification email (thread posts only — record/case comments are
  // flat and can't be replied to). Optional; empty = no notifications.
  const [notifyEmail, setNotifyEmail] = useState("");
  const showNotifyEmail = composer?.mode === "reply" || composer?.mode === "newThread";
  const [threadTitle, setThreadTitle] = useState(saved?.title ?? composer?.presetTitle ?? "");
  useEffect(() => {
    if (!draftKey) return;
    if (body.trim() || threadTitle.trim()) drafts.set(draftKey, { body, title: threadTitle });
    else drafts.delete(draftKey);
  }, [body, threadTitle, draftKey, drafts]);
  // Attached images (up to MAX_ATTACH). A promoted comment's already-uploaded
  // image arrives as presetImageUrl and is sent by name (image_ref) instead.
  const MAX_ATTACH = 4;
  const [imgs, setImgs] = useState<File[]>(composer?.presetImage ? [composer.presetImage] : []);
  const [imgUrl, setImgUrl] = useState<string | null>(composer?.presetImageUrl ?? null);
  // Blob URLs for the thumbnails; revoked when the selection changes or the sheet unmounts.
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = imgs.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [imgs]);
  // Lightbox: index into [...previews, promotedImg?] — tap a thumbnail to inspect it full-size.
  const [lightbox, setLightbox] = useState<number | null>(null);
  const lightboxItems = [...previews, ...(imgUrl && !imgs.length ? [imgUrl] : [])];
  const lightboxSrc = lightbox === null ? null : (lightboxItems[lightbox] ?? null);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useModal(rootRef, !!composer);
  const dragRef = useRef<{ startY: number; dragging: boolean }>({ startY: 0, dragging: false });

  // In-flight guard: without this, double-tapping POST before onSuccess
  // closes the sheet fires a second mutation -> duplicate thread/comment/reply.
  const busy = addComment.isPending || addCaseComment.isPending || reply.isPending || createThread.isPending;
  // No dismissing mid-send: the result toast (and a failed post's draft) would be lost.
  const closeComposer = () => {
    if (!busy) closeSheet();
  };
  // Esc is ours, not OverlayHost's: lightbox first, then the guarded close.
  const escRef = useRef<() => void>(() => {});
  escRef.current = () => (lightbox !== null ? setLightbox(null) : closeComposer());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      escRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!composer) return null;

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    dragRef.current = { startY: e.clientY, dragging: true };
    const el = sheetRef.current;
    if (el) el.style.transition = "none";
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      // pointer capture isn't implemented everywhere (e.g. jsdom) — harmless.
    }
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging) return;
    const d = Math.max(0, e.clientY - dragRef.current.startY);
    const el = sheetRef.current;
    if (el) el.style.transform = `translateY(${d}px)`;
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging) return;
    dragRef.current.dragging = false;
    const d = e.clientY - dragRef.current.startY;
    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = SHEET_TRANSITION;
    if (d > DRAG_CLOSE_PX && !busy) {
      el.style.transform = "translateY(100%)";
      setTimeout(() => closeComposer(), 200);
    } else {
      el.style.transform = "translateY(0)";
    }
  }

  function handleMutationError(err: unknown) {
    if (err instanceof QueuedError) {
      // Saved to the offline outbox: it will be sent, so the draft goes (OverlayHost toasts).
      drafts.delete(draftKey);
      closeComposer();
      return;
    }
    drafts.set(draftKey, { body, title: threadTitle }); // not sent: keep it
    // FRONTEND-CONTEXT.md: "write endpoints may return 429 (rate limit) —
    // surface as a toast" — the exact copy is specified in the Task 16 brief.
    if (err instanceof ApiError && err.status === 429) {
      toast("slow down — too many posts");
    } else if (err instanceof ApiError && [0, 400, 413].includes(err.status)) {
      toast(err.message); // e.g. bad/oversized image; 0 = "Image posts need a connection"
    } else {
      toast("Could not post — try again");
    }
  }

  // Moderation may hold/remove a create (modState + reason on the response):
  // say so plainly instead of a false "Posted". Absent modState = live.
  function postedMessage(
    data?: { moderation?: ModerationNotice; modState?: string; reason?: string | null } | null,
  ): string {
    const state = moderationStateOf(data);
    const reason = moderationReasonOf(data);
    if (state === "held") {
      return `Posted — held for review${reason ? `: ${reason}` : ""}. A moderator checks the evidence.`;
    }
    if (state === "removed") {
      return `Not published — removed${reason ? `: ${reason}` : ""}.`;
    }
    return "Posted";
  }

  function toastPosted(data: { moderation?: ModerationNotice; modState?: string; reason?: string | null } | null | undefined, targetType: ModTargetType, targetId?: string) {
    const st = moderationStateOf(data);
    if ((st === "held" || st === "removed") && targetId) {
      toast(postedMessage(data), {
        label: "Appeal",
        onClick: () => { void appealModeration(targetType, targetId).then(() => toast("Appeal sent — a moderator re-checks the evidence.")).catch(() => toast("Appeal failed — try again")); },
      });
    } else toast(postedMessage(data));
  }

  function handleSubmit() {
    // Belt-and-suspenders: the POST button is already `disabled={busy}`, but
    // guard here too in case a keyboard Enter-to-submit path bypasses that.
    if (busy) return;
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      toast("Say something first"); // prototype line 499
      return;
    }
    const trimmedHandle = handle.trim() || undefined;
    drafts.delete(draftKey); // sent (a failure puts it back in handleMutationError)

    if (composer!.mode === "comment") {
      // A comment targets either a cold case or a record.
      const mutation = composer!.caseSlug ? addCaseComment : addComment;
      mutation.mutate(
        { body: trimmedBody, stance, handle: trimmedHandle, images: imgs.length ? imgs : undefined },
        {
          onSuccess: (data) => {
            toastPosted(data, "comment", data.comment?.id);
            closeComposer();
          },
          onError: handleMutationError,
        },
      );
      return;
    }

    if (composer!.mode === "reply") {
      reply.mutate(
        { body: trimmedBody, stance, handle: trimmedHandle, images: imgs.length ? imgs : undefined, notify_email: notifyEmail.trim() || undefined },
        {
          onSuccess: (data) => {
            toastPosted(data, "post", data.post?.id);
            closeComposer();
          },
          onError: handleMutationError,
        },
      );
      return;
    }

    // mode === 'newThread' — title falls back to the body's first line,
    // matching the prototype's submitComposer (RealUFO.dc.html line 504).
    const title = threadTitle.trim() || trimmedBody.split("\n")[0].slice(0, 70) || "Untitled thread";
    createThread.mutate(
      {
        board: composer!.boardId || "uap",
        title,
        op_body: trimmedBody,
        stance,
        handle: trimmedHandle,
        source_record_id: composer!.sourceRecordId,
        case_slug: composer!.caseSlug,
        images: imgs.length ? imgs : undefined,
        image_ref: !imgs.length && imgUrl ? imgUrl.split("/").pop() : undefined,
        notify_email: notifyEmail.trim() || undefined,
      },
      {
        onSuccess: async (data) => {
          toastPosted(data, "thread", data.thread?.id);
          // Removed on arrival: there is no live thread to land on.
          if (moderationStateOf(data) === "removed") {
            closeComposer();
            return;
          }
          // Replace the composer's history entry (see OverlayProvider) and close
          // only after the router has written it, so closeComposer finds no
          // overlay entry left to pop.
          await navigate(`/thread/${data.thread.id}`, { replace: true });
          closeComposer();
        },
        onError: handleMutationError,
      },
    );
  }

  const asLabel = handle.trim() || "Anonymous"; // prototype line 645

  return (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label={HEADLINES[composer.mode].toLowerCase()} className="fixed inset-0 z-[80] animate-[fadein_.2s_ease]" data-composer>
      <div
        onClick={closeComposer}
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: "rgba(0,0,0,.62)" }}
      />
      <div
        ref={sheetRef}
        className="absolute inset-x-0 bottom-0 animate-[sheetin_.34s_cubic-bezier(.32,.72,0,1)] rounded-t-[22px] border-t border-line2 bg-bg2 px-4 pb-4 pt-2"
      >
        {/* Drag handle — not in the prototype markup (which has no dedicated
            grab affordance), added so sheetDown/Move/End can be ported without
            capturing pointer events meant for the close button / inputs below. */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            // a cancelled drag (scroll took over, call came in) springs back, never closes
            dragRef.current.dragging = false;
            const el = sheetRef.current;
            if (el) {
              el.style.transition = SHEET_TRANSITION;
              el.style.transform = "translateY(0)";
            }
          }}
          className="mb-2 flex touch-none justify-center py-1"
          aria-hidden="true"
        >
          <div className="h-[5px] w-[42px] rounded-full bg-line2" />
        </div>

        <div className="mb-4 flex items-center gap-2">
          <div className="flex-1">
            <div className="font-pixel text-[8px] tracking-[.5px] text-ink">{HEADLINES[composer.mode]}</div>
          </div>
          <AstryxScope className="flex-none">
            <IconButton label="Close composer" variant="secondary" size="sm" onClick={closeComposer} icon={<X size={15} strokeWidth={2} aria-hidden="true" />} />
          </AstryxScope>
        </div>

        {composer.refLabel && (
          <div className="mb-3 flex items-center gap-2 rounded-[10px] border border-line2 bg-surface px-3 py-2">
            <span className="flex-none text-sm" aria-hidden="true">
              ◨
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[8.5px] tracking-[.5px] text-faint">REFERENCING FILE</div>
              <div className="mt-1 truncate text-xs text-cyan">{composer.refLabel}</div>
            </div>
          </div>
        )}

        {composer.mode === "newThread" && (
          <AstryxScope className="mb-3">
            <TextInput
              label="Thread title"
              isLabelHidden
              value={threadTitle}
              onChange={(v) => setThreadTitle(v)}
              placeholder="Thread title"
              width="100%"
            />
          </AstryxScope>
        )}

        <div data-scroll className="mb-3 flex gap-2 overflow-x-auto pb-1 [&>*]:flex-none">
          {STANCE_OPTS.map((o) => {
            const active = stance === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => setStance(o.id)}
                className="flex flex-none items-center justify-center gap-1 whitespace-nowrap rounded-[9px] border px-2.5 py-2 font-mono text-[10px] font-semibold active:scale-[.96]"
                style={{
                  borderColor: o.color,
                  background: active ? o.color : "transparent",
                  color: active ? "var(--on-signal)" : o.color,
                }}
              >
                <o.icon size={11} strokeWidth={2.25} aria-hidden="true" />
                {o.label}
              </button>
            );
          })}
        </div>

        <AstryxScope>
          <TextArea
            label="Your post"
            isLabelHidden
            value={body}
            onChange={(v) => setBody(v)}
            placeholder="Say your piece. Keep it sourced."
            rows={5}
            width="100%"
          />
        </AstryxScope>

        <div className="mt-3 flex items-center gap-2">
          <AstryxScope className="min-w-0 flex-1">
            <TextInput
              label="Handle (optional)"
              isLabelHidden
              value={handle}
              onChange={(v) => setHandle(v)}
              placeholder="handle (optional)"
              width="100%"
            />
          </AstryxScope>
          {(imgs.length > 0 || imgUrl) && (
            <div className="flex flex-none items-center gap-2">
              {previews.map((src, i) => (
                <span key={src} className="relative flex-none">
                  <button
                    type="button"
                    onClick={() => setLightbox(i)}
                    aria-label={`View attached image ${i + 1} of ${previews.length}`}
                    className="block h-[38px] w-[38px] overflow-hidden rounded-[8px] border border-line2 active:scale-[.94]"
                  >
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgs(imgs.filter((_, j) => j !== i))}
                    aria-label={`Remove image ${i + 1}`}
                    className="absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full border border-line2 bg-bg2 text-dim active:scale-[.94] before:absolute before:-inset-[4px] before:content-['']"
                  >
                    <X size={10} strokeWidth={2.5} aria-hidden="true" />
                  </button>
                </span>
              ))}
              {imgUrl && !imgs.length && (
                <span className="relative flex-none">
                  <button
                    type="button"
                    onClick={() => setLightbox(previews.length)}
                    aria-label="View attached image"
                    className="block h-[38px] w-[38px] overflow-hidden rounded-[8px] border border-line2 active:scale-[.94]"
                  >
                    <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgUrl(null)}
                    aria-label="Remove image"
                    className="absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full border border-line2 bg-bg2 text-dim active:scale-[.94] before:absolute before:-inset-[4px] before:content-['']"
                  >
                    <X size={10} strokeWidth={2.5} aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
          )}
          {imgs.length < MAX_ATTACH && (
            <label title="Attach images" className="flex-none cursor-pointer rounded-[10px] border border-dashed border-line2 px-3 py-2 text-dim active:scale-[.96]">
              <ImagePlus size={16} strokeWidth={1.75} aria-hidden="true" />
              <input
                type="file"
                aria-label="Attach images"
                accept="image/jpeg,image/png,image/gif,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = ""; // allow re-picking the same files
                  const room = MAX_ATTACH - imgs.length;
                  if (picked.length > room) toast(`up to ${MAX_ATTACH} images`);
                  const ok: File[] = [];
                  for (const f of picked.slice(0, room)) {
                    if (f.size > 8 * 1024 * 1024) {
                      toast("image too large (max 8 MB)");
                      continue;
                    }
                    ok.push(f);
                  }
                  if (ok.length) {
                    setImgs([...imgs, ...ok]);
                    setImgUrl(null); // fresh uploads replace a promoted ref
                  }
                }}
              />
            </label>
          )}
        </div>

        {showNotifyEmail && (
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <BellRing size={15} strokeWidth={1.75} aria-hidden="true" className="flex-none text-dim" />
              <AstryxScope className="min-w-0 flex-1">
                <TextInput
                  label={t("thread.notifyEmailPh")}
                  isLabelHidden
                  value={notifyEmail}
                  onChange={(v) => setNotifyEmail(v)}
                  placeholder={t("thread.notifyEmailPh")}
                  type="email"
                  autoComplete="email"
                  width="100%"
                />
              </AstryxScope>
            </div>
            <p className="mt-2 font-mono text-[9.5px] leading-[1.5] text-faint">{t("thread.notifyEmailHint")}</p>
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <span className="flex-1 font-mono text-[9.5px] text-faint">◉ Posting as {asLabel}</span>
          <AstryxScope className="flex-none">
            <Button
              label="POST"
              variant="primary"
              onClick={handleSubmit}
              isDisabled={busy}
              isLoading={busy}
              icon={<Send size={13} strokeWidth={2.25} aria-hidden="true" />}
            />
          </AstryxScope>
        </div>
      </div>

      {/* Attachment lightbox — tap a thumbnail to inspect it full-size before posting.
          Lives inside the composer (above the sheet) so the draft survives; Esc/backdrop closes. */}
      {lightboxSrc && (
        <div className="fixed inset-0 z-[90] flex animate-[fadein_.2s_ease] flex-col" style={{ background: "rgba(0,0,0,.94)" }} data-composer-lightbox>
          <div className="flex flex-none items-center gap-2 px-4 py-4">
            <span className="flex-1 font-mono text-[11px] text-dim">
              {lightboxItems.length > 1 ? `${(lightbox ?? 0) + 1} / ${lightboxItems.length}` : "attached image"}
            </span>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close image viewer"
              className="grid h-9 w-9 flex-none place-items-center rounded-[10px] border border-line2 text-white active:scale-[.94]"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-3" onClick={() => setLightbox(null)}>
            <img
              src={lightboxSrc}
              alt="attached image full size"
              className="max-h-full max-w-full rounded-[10px] object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            {lightboxItems.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightbox((i) => (i === null ? i : (i - 1 + lightboxItems.length) % lightboxItems.length));
                  }}
                  className="absolute left-3 top-1/2 grid h-[38px] w-[38px] -translate-y-1/2 place-items-center rounded-full border border-white/25 text-white active:scale-90"
                  style={{ background: "rgba(0,0,0,.5)" }}
                >
                  <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightbox((i) => (i === null ? i : (i + 1) % lightboxItems.length));
                  }}
                  className="absolute right-3 top-1/2 grid h-[38px] w-[38px] -translate-y-1/2 place-items-center rounded-full border border-white/25 text-white active:scale-90"
                  style={{ background: "rgba(0,0,0,.5)" }}
                >
                  <ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Composer;
