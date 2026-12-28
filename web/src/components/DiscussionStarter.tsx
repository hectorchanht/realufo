// Pinned AI discussion prompt for quiet doc pages: one sharp, document-specific
// question to give lurkers something concrete to react to instead of a blank
// box. Renders only while the record has fewer than STARTER_MAX_COMMENTS
// comments; hidden once discussion is alive. Dismiss persists per record in
// localStorage. The "Reply" affordance focuses the sticky quick-reply bar via
// the onReply callback (same focus pattern as the vote nudge).
// Every reader sees the same shared question; "Change AI model" lets one reader have
// it rewritten by the model they picked, for their eyes only.
import { Button, IconButton } from "@astryxdesign/core";
import { useState } from "react";
import { MessageCircle, RefreshCw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { DEFAULT_PICK, modelLabel, type AskPick } from "../../../worker/lib/askModels";
import { ApiError } from "../api/client";
import { useDiscussionStarter, useRewriteStarter } from "../api/queries";
import { askNotReady, useAskAi } from "../lib/askAi";
import { useLang } from "../lib/lang";
import AskModelPicker from "./AskModelPicker";
import AstryxScope from "./AstryxScope";

export const STARTER_MAX_COMMENTS = 3;

const dismissedKey = (id: string) => `realufo.starter.dismissed.${id}`;

export function DiscussionStarter({
  recordId,
  commentCount,
  onReply,
}: {
  recordId: string;
  commentCount: number;
  onReply: () => void;
}) {
  const { lang, t } = useLang();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(dismissedKey(recordId)) === "1";
    } catch {
      return false;
    }
  });
  const quiet = commentCount < STARTER_MAX_COMMENTS;
  const { data } = useDiscussionStarter(recordId, lang, quiet && !dismissed);
  const ai = useAskAi();
  const rewrite = useRewriteStarter(recordId, lang);
  const [picking, setPicking] = useState(false);
  const [own, setOwn] = useState<{ recordId: string; question: string; by: AskPick } | null>(null);
  if (!quiet || dismissed || !data?.question) return null;

  const mine = own?.recordId === recordId ? own : null;
  const by = mine?.by ?? DEFAULT_PICK;
  const same = by.provider === ai.provider && by.model === ai.model;
  const runRewrite = () => {
    if (rewrite.isPending) return;
    rewrite.mutate(ai, {
      onSuccess: (r) => r.question && setOwn({ recordId, question: r.question, by: { provider: ai.provider, model: ai.model } }),
    });
  };

  const dismiss = () => {
    try {
      localStorage.setItem(dismissedKey(recordId), "1");
    } catch {
      // private mode: dismissal just lasts the session
    }
    setDismissed(true);
  };

  return (
    <div className="mb-4 rounded-xl border border-line2 bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[.6px] text-violet">
          <Sparkles size={12} aria-hidden="true" />
          {t("doc.starterLabel")}
        </span>
        <AstryxScope className="flex-none">
          <IconButton label={t("doc.dismiss")} variant="ghost" size="sm" onClick={dismiss} icon={<X size={14} aria-hidden="true" />} />
        </AstryxScope>
      </div>
      <p aria-live="polite" className="text-[13.5px] leading-[1.6] text-ink">{mine?.question ?? data.question}</p>
      <AstryxScope className="mt-2 flex items-center gap-1">
        <IconButton label={t("doc.starterReply")} tooltip={t("doc.starterReply")} variant="ghost" size="sm" onClick={onReply} style={{ color: "var(--cyan)" }} icon={<MessageCircle size={17} aria-hidden="true" />} />
        <IconButton label={t("doc.starterModel")} tooltip={t("doc.starterModel")} variant="ghost" size="sm" aria-expanded={picking} onClick={() => setPicking((v) => !v)} icon={<SlidersHorizontal size={16} aria-hidden="true" />} />
        <span className="ml-1 truncate text-[11px] text-dim">{modelLabel(by)}</span>
      </AstryxScope>
      {picking && (
        <div className="mt-2 border-t border-line pt-3">
          <AskModelPicker />
          <AstryxScope className="mt-2">
            <Button
              label={t("doc.starterRewrite")}
              variant="secondary"
              size="sm"
              isDisabled={same || askNotReady(ai)}
              isLoading={rewrite.isPending}
              onClick={runRewrite}
              icon={<RefreshCw size={14} aria-hidden="true" />}
            />
          </AstryxScope>
          {rewrite.error && (
            <p role="alert" className="mt-2 text-[12px] text-dim [overflow-wrap:anywhere]">
              {rewrite.error instanceof ApiError ? rewrite.error.message : "Couldn't reach the archive — try again"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
