// StrangeDocs showcase cards: title/topic/date/summary + provenance label,
// linking to the strangedocs.com canonical (no full-text copying — authority
// stays with StrangeDocs). Text cards by design: StrangeDocs has no per-doc
// thumbnails, so none are faked.
import { Link } from "react-router-dom";
import { STRANGE_DOCS, STRANGE_LABEL, type StrangeDoc } from "../lib/strangedocs";

export function StrangeDocCard({ doc }: { doc: StrangeDoc }) {
  return (
    <a
      href={doc.link}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-[44px] min-w-0 flex-col gap-1.5 overflow-hidden rounded-2xl border border-line bg-surface px-4 py-3.5 active:scale-[.99]"
    >
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[.5px] text-faint">{doc.topic || "Declassified files"}</span>
        <span className="flex-none font-mono text-[10px] text-faint">{doc.date}</span>
      </span>
      <span className="text-[14px] font-medium leading-[1.45] text-ink">{doc.title}</span>
      <span className="line-clamp-3 text-[12.5px] leading-[1.55] text-dim">{doc.summary}</span>
      <span className="mt-auto pt-1 font-mono text-[11px] text-signal">Strange Docs ↗</span>
    </a>
  );
}

// Home section (below the archive content, never in main nav). Hidden
// entirely when the snapshot is empty — no empty shell.
export function StrangeDocsSection({ limit = 4 }: { limit?: number }) {
  if (STRANGE_DOCS.length === 0) return null;
  return (
    <section aria-labelledby="feed-strange" className="mt-6">
      <div className="mx-0.5 mb-1 flex items-baseline justify-between gap-2">
        <h2 id="feed-strange" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
          ◆ Strange Docs
        </h2>
        <Link to="/strange" className="flex min-h-[44px] items-center font-mono text-[11px] text-signal">
          see all ›
        </Link>
      </div>
      <p className="mx-0.5 mb-3 text-[12.5px] leading-[1.55] text-dim">{STRANGE_LABEL}. Verified records only — the documents themselves, on the record.</p>
      <div className="grid grid-cols-1 gap-2 min-[900px]:grid-cols-2">
        {STRANGE_DOCS.slice(0, limit).map((d) => (
          <StrangeDocCard key={d.id} doc={d} />
        ))}
      </div>
    </section>
  );
}
