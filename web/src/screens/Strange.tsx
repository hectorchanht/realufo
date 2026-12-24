// /strange — StrangeDocs sister-archive showcase (Hector 2026-12-24).
// Verified+reviewed records only, from the build-time snapshot; cards link
// to strangedocs.com canonicals. Crawler body/meta live in worker/lib/pages.ts.
import { StrangeDocCard } from "../components/StrangeDocs";
import { STRANGE_DOCS, STRANGE_LABEL } from "../lib/strangedocs";
import { useSetPageTitle } from "../lib/pageTitle";

export default function Strange() {
  useSetPageTitle("Strange Docs", "declassified files");
  return (
    <div>
      <h1 className="mx-0.5 mb-1 font-pixel text-[11px] font-normal uppercase tracking-[1px] text-ink">◆ Strange Docs</h1>
      <p className="mx-0.5 mb-4 max-w-[65ch] text-[13.5px] leading-[1.65] text-dim">
        {STRANGE_LABEL}: court records, FOIA releases and declassified files beyond the UAP archive — Epstein, JFK, MKUltra-era
        programmes and the rest of the record. Every file below is verified against primary sources; disputed and unreviewed
        material never appears here. Read the full file at{" "}
        <a href="https://strangedocs.com/" target="_blank" rel="noopener noreferrer" className="text-signal underline decoration-dotted underline-offset-2">
          strangedocs.com
        </a>
        .
      </p>
      {STRANGE_DOCS.length === 0 ? (
        <p className="mx-0.5 text-[13px] text-dim">
          The showcase is temporarily empty — the full archive is at{" "}
          <a href="https://strangedocs.com/" target="_blank" rel="noopener noreferrer" className="text-signal underline decoration-dotted underline-offset-2">
            strangedocs.com
          </a>
          .
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 min-[900px]:grid-cols-2">
          {STRANGE_DOCS.map((d) => (
            <StrangeDocCard key={d.id} doc={d} />
          ))}
        </div>
      )}
    </div>
  );
}
