// Report a post/thread/comment to moderation. A report is a SIGNAL, not a
// verdict (Hector 2026-12-24): it queues the target for review, and the
// decision rests on the evidence — report count alone never removes
// anything. The copy below says exactly that, before and after sending, so
// reporting never feels like a downvote-brigade button.
//
// Two pieces so the picker can live full-width under the post footer instead
// of squeezing into the footer row (no-stretch): ReportButton is the 44px
// footer toggle; ReportPanel is the reason picker the parent renders below.
// The POST rides the shared api client (useReportPost), so it carries the
// same X-Anon-Id header as votes/posts.
import { Flag } from "lucide-react";
import { useState } from "react";
import { useReportPost } from "../api/queries";
import type { ModReportReason, ModTargetType } from "../api/types";

const REASONS: { value: ModReportReason; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment" },
  { value: "doxxing", label: "Doxxing / personal info" },
  { value: "other", label: "Other" },
];

export interface ReportTarget {
  targetType: ModTargetType;
  targetId: string;
}

export function ReportButton({
  label,
  open,
  reported,
  onToggle,
}: {
  /** Human label for aria, e.g. "No.24420001". */
  label?: string;
  open: boolean;
  reported?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={label ? `Report ${label}` : "Report"}
      disabled={reported}
      onClick={onToggle}
      className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center gap-1.5 rounded-[10px] px-2 font-mono text-[11px] text-faint transition hover:bg-surface hover:text-ink active:scale-[.97] disabled:opacity-70"
    >
      <Flag size={14} strokeWidth={1.75} aria-hidden="true" className="flex-none" />
      {reported ? "Reported" : "Report"}
    </button>
  );
}

type Phase = "picking" | "sending" | "done" | "error";

export function ReportPanel({
  targetType,
  targetId,
  onReported,
  onClose,
}: ReportTarget & { onReported?: () => void; onClose?: () => void }) {
  const report = useReportPost();
  const [phase, setPhase] = useState<Phase>("picking");

  function send(reason: ModReportReason) {
    setPhase("sending");
    report.mutate(
      { targetType, targetId, reason },
      {
        onSuccess: () => {
          setPhase("done");
          onReported?.();
        },
        onError: () => setPhase("error"),
      },
    );
  }

  if (phase === "done") {
    return (
      <div role="status" className="mt-2 flex min-w-0 items-center gap-2 rounded-[12px] border border-line2 bg-surface px-3 py-2">
        <p className="min-w-0 flex-1 text-[12px] leading-[1.45] text-dim">
          Thanks — report received. A moderator reviews the evidence; report count alone never decides.
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center rounded-[10px] px-2 font-mono text-[11px] text-cyan active:scale-[.97]"
          >
            Close
          </button>
        )}
      </div>
    );
  }

  return (
    <div role="group" aria-label="Report reason" className="mt-2 min-w-0 rounded-[12px] border border-line2 bg-surface p-2">
      <p className="px-1 pb-1 text-[12px] leading-[1.45] text-dim">
        Reports are reviewed on the evidence — the number of reports alone never removes a post.
      </p>
      <div className="grid grid-cols-1 gap-1 min-[420px]:grid-cols-2">
        {REASONS.map((r) => (
          <button
            key={r.value}
            type="button"
            disabled={phase === "sending"}
            onClick={() => send(r.value)}
            className="flex min-h-[44px] min-w-0 items-center rounded-[10px] px-3 text-left font-mono text-[12px] text-ink transition hover:bg-surface2 active:scale-[.99] disabled:opacity-60"
          >
            {phase === "sending" ? "Sending…" : r.label}
          </button>
        ))}
      </div>
      {phase === "error" && (
        <p role="alert" className="px-1 pt-1 text-[12px] leading-[1.45]" style={{ color: "var(--amber)" }}>
          Couldn’t send the report — check your connection and tap a reason to retry.
        </p>
      )}
    </div>
  );
}
