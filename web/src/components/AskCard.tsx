// "Ask the Archive" answer card (Spec 3 §4.4), shared by the live answer
// (AskAnswer) and a shared answer's page (AskShared). Answer is plain text;
// each [n] becomes a button that scrolls to + flashes source n.
import { TextInput } from "@astryxdesign/core";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import AstryxScope from "./AstryxScope";
import { useHubs } from "../api/queries";
import { docTitleParts } from "../lib/docTitle";
import { scrollBehavior } from "../lib/motion";
import { absUrl, type ShareResult } from "../lib/shareLink";
import { modelLabel, type AskPick } from "../../../worker/lib/askModels";
import type { AskSource, HubKind, HubLinks } from "../api/types";

// Same title rule as cards: id prefix stripped, id shown once unless it only respells the title.
const srcTitle = (s: { record_id: string; title: string; kind?: string }) => docTitleParts(s.record_id, s.title, s.kind);

export const CARD = "mb-4 rounded-xl border border-line2 bg-surface px-3 py-3";
/* The ACTION / ICON_ACTION class strings were retired by the Astryx
   adoption (fleet wave step 2): the footer action family is now Astryx
   IconButton (variant="secondary", size="sm") inside the footer scope. */

const CHIP_KINDS: HubKind[] = ["release", "agency", "location", "decade"];

const CHIP = "rounded-[5px] border border-line px-2 py-0.5 font-mono text-[9px]";

// Small links from a source row to the hubs it belongs to (R06, FBI, 1950s…).
function hubChips(hubs: HubLinks | undefined, labels: Map<string, string>) {
  if (!hubs) return [];
  return CHIP_KINDS.filter((k) => hubs[k]).map((k) => {
    const slug = hubs[k]!;
    const text = k === "release" ? `R${slug.padStart(2, "0")}` : k === "decade" ? slug : (labels.get(`${k}/${slug}`) ?? slug);
    return (
      <Link key={k} to={`/${k}/${slug}`} className={`${CHIP} text-dim hover:text-signal`}>
        {text}
      </Link>
    );
  });
}

// Hub chips, then "AI" when the match was AI-written text, then the PDF page link.
function SourceChips({ s, labels }: { s: AskSource; labels: Map<string, string> }) {
  const chips = hubChips(s.hubs, labels);
  if (s.ai)
    chips.push(
      <span
        key="ai"
        title={`Matched an AI-written ${s.ai === "summary" ? "summary" : "key moments list"} of this file, not the file's own text`}
        className={`${CHIP} text-dim`}
      >
        AI
      </span>
    );
  if (s.kind === "pdf" && s.page > 0)
    chips.push(
      <a
        key="page"
        href={`/api/file/${encodeURIComponent(s.record_id)}#page=${s.page}`}
        target="_blank"
        rel="noopener"
        aria-label={`open at p.${s.page}`}
        className={`${CHIP} text-cyan hover:border-cyan`}
      >
        p.{s.page}
      </a>
    );
  return chips.length ? <span data-scroll className="mt-1 flex gap-1 overflow-x-auto pb-1 [&>*]:flex-none">{chips}</span> : null;
}

export function AskCard({ question, data, footer }: { question: string; data: { answer: string; sources: AskSource[]; model?: AskPick }; footer?: ReactNode }) {
  const [flash, setFlash] = useState<number | null>(null);
  const { data: hubsData } = useHubs();
  const hubLabels = new Map((hubsData?.hubs ?? []).map((h) => [`${h.kind}/${h.slug}`, h.label]));

  function cite(n: number) {
    document.getElementById(`ask-src-${n}`)?.scrollIntoView?.({ block: "nearest", behavior: scrollBehavior() });
    setFlash(n);
    setTimeout(() => setFlash((cur) => (cur === n ? null : cur)), 1200);
  }

  const parts = data.answer.split(/(\[\d+\])/);
  return (
    <section className={CARD} aria-label="archive answer">
      <div className="mb-1 font-mono text-[9px] tracking-[.5px] text-signal">◉ ARCHIVE ANSWER</div>
      <div className="mb-2 font-mono text-[12px] text-dim">{question}</div>
      <p className="whitespace-pre-wrap text-[13.5px] leading-[1.55] text-ink">
        {parts.map((p, i) => {
          const m = /^\[(\d+)\]$/.exec(p);
          if (!m) return p;
          const n = Number(m[1]);
          return (
            <sup key={i}>
              <button type="button" aria-label={`source ${n}`} onClick={() => cite(n)} className="px-0.5 font-mono text-[10px] text-cyan">
                [{n}]
              </button>
            </sup>
          );
        })}
      </p>
      {data.sources.length > 0 && (
        <ol className="mt-4 flex flex-col gap-2">
          {data.sources.map((s) => (
            <li
              key={s.n}
              id={`ask-src-${s.n}`}
              data-flash={flash === s.n ? "true" : "false"}
              className="relative flex items-center gap-2 rounded-lg border border-line px-2 py-2 transition-colors data-[flash=true]:border-signal"
            >
              {/* source number sits on the top border, legend-style, so it takes no row space */}
              <span className="absolute -top-1.5 left-2 bg-surface px-1 font-mono text-[9px] leading-none text-faint">[{s.n}]</span>
              {s.thumb && (
                // duplicate of the title link next to it: hidden from AT and the tab order
                <Link to={`/doc/${s.record_id}`} aria-hidden="true" tabIndex={-1} className="flex-none">
                  <img src={s.thumb} alt="" loading="lazy" className="h-8 w-8 rounded object-cover" />
                </Link>
              )}
              {/* id, title (2 lines) and one wrapping chip row stack, so chips never squeeze the title on phones */}
              <div className="flex min-w-0 flex-1 flex-col">
                <Link to={`/doc/${s.record_id}`} className="text-[12px] leading-snug text-ink hover:text-signal">
                  {srcTitle(s).showId && <span className="block truncate font-mono text-[9.5px] text-faint">{srcTitle(s).id}</span>}
                  <span className="line-clamp-2">{srcTitle(s).title}</span>
                </Link>
                <SourceChips s={s} labels={hubLabels} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-2 font-mono text-[9.5px] text-faint">
        AI answer{data.model && ` by ${modelLabel(data.model)}`}, drawn from archive text, OCR &amp; AI descriptions — can be wrong. Check the sources.
      </p>
      {footer && (
        <div className="mt-2 border-t border-line pt-2">
          <AstryxScope className="flex flex-wrap items-center gap-2">{footer}</AstryxScope>
        </div>
      )}
    </section>
  );
}

// What happened after a share: "link copied", or the link itself to copy by hand.
export function ShareNote({ result, url }: { result: ShareResult | null; url: string }) {
  if (result === "copied") return <span className="font-mono text-[10px] text-faint">link copied</span>;
  if (result !== "failed") return null;
  return (
    <TextInput
      label="share link"
      isLabelHidden
      isReadOnly
      value={absUrl(url)}
      onFocus={(e) => (e.currentTarget as HTMLInputElement).select()}
      containerClassName="min-w-0 flex-1"
    />
  );
}
