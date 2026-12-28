// Live "Ask the Archive" answer: fetches /api/ask, shows loading/error states,
// and lets the asker share it as a public page (Spec 8 §3.3).
import { IconButton } from "@astryxdesign/core";
import { RotateCw, Share2, Undo2, Megaphone } from "lucide-react";
import { BrandIcon } from "./SiteFooter";
import { useState } from "react";
import { providerOf } from "../../../worker/lib/askModels";
import { useAsk, useShareAsk } from "../api/queries";
import { needsAskKey, useAskAi } from "../lib/askAi";
import { ApiError } from "../api/client";
import { shareLink, xIntent, type ShareResult } from "../lib/shareLink";
import { AskCard, ShareNote, CARD } from "./AskCard";
import AstryxScope from "./AstryxScope";
import type { AskResponse } from "../api/types";

function errorCopy(e: unknown) {
  if (e instanceof ApiError && e.status === 429) return "slow down — too many questions";
  if (e instanceof ApiError && e.status === 503) return "Ask is resting — try again later";
  return null;
}

function ShareControls({ question, logId }: { question: string; logId: number }) {
  const share = useShareAsk();
  const [url, setUrl] = useState<string | null>(null);
  const [result, setResult] = useState<ShareResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [undoFailed, setUndoFailed] = useState(false);

  function publish() {
    if (share.isPending) return;
    setFailed(false);
    setUndoFailed(false);
    share.mutate(
      { id: logId, public: true },
      {
        onSuccess: async (r) => {
          setUrl(r.url);
          setResult(await shareLink(question, r.url));
        },
        onError: () => setFailed(true),
      }
    );
  }

  if (!url)
    return (
      <>
        <IconButton label="share" tooltip="share" variant="secondary" size="sm" isDisabled={share.isPending} onClick={publish} icon={<Share2 size={16} strokeWidth={1.75} aria-hidden="true" />} />
        {failed && <span className="font-mono text-[10px] text-dim">couldn't share — try again</span>}
      </>
    );
  return (
    <>
      <span className="font-mono text-[10px] text-signal">✓ shared</span>
      <IconButton label="Share link" tooltip="Share link" variant="secondary" size="sm" onClick={/* design-lint: skip T28 — local: OS share sheet (it is the feedback) or clipboard fallback, no network */ async () => setResult(await shareLink(question, url))} icon={<Share2 size={16} strokeWidth={1.75} aria-hidden="true" />} />
      <IconButton label="Post on X" tooltip="Post on X" variant="secondary" size="sm" href={xIntent(question, url)} target="_blank" rel="noopener" icon={<BrandIcon name="X" size={14} />} />
      <IconButton
        label="undo"
        tooltip="undo"
        variant="secondary"
        size="sm"
        isDisabled={share.isPending}
        onClick={() => {
          if (share.isPending) return;
          setUndoFailed(false);
          share.mutate(
            { id: logId, public: false },
            { onSuccess: () => { setUrl(null); setResult(null); }, onError: () => setUndoFailed(true) }
          );
        }}
        icon={<Undo2 size={16} strokeWidth={1.75} aria-hidden="true" />}
      />
      {undoFailed && <span className="font-mono text-[10px] text-dim">couldn't undo — try again</span>}
      <ShareNote result={result} url={url} />
    </>
  );
}

type AskAnswerProps = { question: string; onPost?: (data: AskResponse) => void };

// One persistent live region, so screen readers hear loading → answer/error.
export function AskAnswer(props: AskAnswerProps) {
  return (
    <div aria-live="polite">
      <AskAnswerBody {...props} />
    </div>
  );
}

function AskAnswerBody({ question, onPost }: AskAnswerProps) {
  const ai = useAskAi();
  const { data, isLoading, error, refetch } = useAsk(question, ai);

  if (needsAskKey(ai))
    return (
      <div className={`${CARD} text-[12.5px] text-dim`}>
        Add your {providerOf(ai.provider)!.label} API key above to get this answer, or pick a free model.
      </div>
    );

  if (!ai.model)
    return <div className={`${CARD} text-[12.5px] text-dim`}>Choose a {providerOf(ai.provider)!.label} model above to get this answer.</div>;

  if (isLoading) return <div className={`${CARD} font-mono text-[11px] text-faint`}>◉ consulting the archive…</div>;
  if (error) {
    const copy = errorCopy(error);
    // 400/502: the worker says what is wrong with the picked provider or its key.
    const ownProvider = error instanceof ApiError && (error.status === 400 || error.status === 502) ? error.message : null;
    return (
      <div className={`${CARD} flex items-center gap-3 font-mono text-[11px] text-dim`}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{copy ?? ownProvider ?? "Couldn't reach the archive — try again"}</span>
        {!copy && (
          <AstryxScope>
            <IconButton label="Retry" tooltip="Retry" variant="secondary" size="sm" onClick={() => refetch()} icon={<RotateCw size={16} strokeWidth={1.75} aria-hidden="true" />} />
          </AstryxScope>
        )}
      </div>
    );
  }
  if (!data) return null;

  const canShare = data.sources.length > 0 && data.log_id != null;
  const canPost = data.sources.length > 0 && !!onPost;
  return (
    <AskCard
      question={question}
      data={data}
      footer={
        canShare || canPost ? (
          <>
            {canShare && <ShareControls key={data.log_id} question={question} logId={data.log_id!} />}
            {canPost && (
              <IconButton label="post to a board" tooltip="post to a board" variant="secondary" size="sm" onClick={() => onPost!(data)} icon={<Megaphone size={16} strokeWidth={1.75} aria-hidden="true" />} />
            )}
          </>
        ) : undefined
      }
    />
  );
}

export default AskAnswer;
