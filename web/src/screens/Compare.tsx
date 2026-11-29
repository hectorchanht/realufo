// /compare?a=<id>&b=<id> — side-by-side record comparison, for spotting what
// changed between releases (redactions, renames, new summaries). Differing
// values are highlighted; each column links back to its doc page.
import { Button, IconButton, TextInput } from "@astryxdesign/core";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, X, ChevronLeft, ChevronRight } from "lucide-react";
import AstryxScope from "../components/AstryxScope";
import { useRecord, useRecords } from "../api/queries";
import { useSetPageTitle } from "../lib/pageTitle";
import { Skeleton } from "../components/Skeleton";
import type { RecordDetail } from "../api/types";

function Picker({ label, value, onPick }: { label: string; value: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const { data } = useRecords({ q, limit: 6 }, { enabled: open && q.trim().length > 1 });
  const hits = data?.records ?? [];
  return (
    <div className="relative min-w-0 flex-1">
      <div className="mb-1 font-mono text-[10px] uppercase tracking-[.5px] text-faint">{label}</div>
      <AstryxScope className="flex items-start gap-2">
        <TextInput
          label={`${label} record search`}
          isLabelHidden
          value={q}
          onChange={(v) => { setQ(v); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={value || "Search records…"}
          containerClassName="min-w-0 flex-1"
        />
        {value && (
          <IconButton label={`Clear ${label}`} variant="ghost" onClick={() => onPick("")} icon={<X size={16} />} />
        )}
      </AstryxScope>
      {value && !open && (
        <div className="mt-1 truncate font-mono text-[11px] text-signal">{value}</div>
      )}
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-[240px] w-full overflow-auto rounded-xl border border-line bg-bg shadow-[var(--shadow)]">
          {hits.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onPick(r.id); setQ(""); setOpen(false); }}
                className="block w-full px-3 py-2 text-left hover:bg-surface"
              >
                <div className="truncate font-mono text-[12px] text-signal">{r.id}</div>
                <div className="truncate text-[13px] text-dim">{r.title}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Row = { label: string; value: string | null };

/** Per-row "does A differ from B" flags (aligned by index). Exported for tests. */
export function diffFlags(a: Row[], b: Row[]): boolean[] {
  return a.map((row, i) => b[i] !== undefined && row.value !== b[i].value);
}

function rowsOf(d: RecordDetail | undefined): Row[] {
  if (!d) return [];
  const r = d.record as unknown as Record<string, unknown>;
  const rel = d.release ? `Release ${String(d.release.no).padStart(2, "0")} · ${d.release.date}` : null;
  const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
  return [
    { label: "Title", value: str(r.title) },
    { label: "Archive", value: str(r.archive) },
    { label: "Agency", value: str((r as { agency_full?: string }).agency_full ?? r.agency) },
    { label: "Release", value: rel },
    { label: "Kind", value: str(r.kind) },
    { label: "Location", value: str(r.location) },
    { label: "Incident date", value: str(r.incident_date) },
    { label: "Doc date", value: str(r.doc_date) },
    { label: "Summary", value: str(r.summary) },
    { label: "AI summary", value: d.fullText?.aiSummary ? "✓" : "—" },
    { label: "Full text", value: d.fullText ? `${d.fullText.total_pages} pages` : "—" },
    { label: "TL;DR", value: d.tldr ? "✓" : "—" },
  ];
}

function Column({ id, rows, other }: { id: string; rows: Row[]; other: Row[] }) {
  if (!id)
    return (
      <div className="min-w-0 flex-1 rounded-2xl border border-dashed border-line p-6 text-center font-mono text-[12px] text-faint">
        Pick a record ↑
      </div>
    );
  if (!rows.length)
    return (
      <div className="min-w-0 flex-1">
        <Skeleton rows={8} h={24} />
      </div>
    );
  const r = rows[0];
  return (
    <div className="min-w-0 flex-1">
      <Link to={`/doc/${encodeURIComponent(id)}`} className="mb-3 block">
        <div className="truncate font-mono text-[12px] text-signal">{id}</div>
        <div className="text-[15px] font-bold leading-snug text-ink hover:underline">{r.value || id}</div>
      </Link>
      <dl>
        {rows.slice(1).map((row, i) => {
          const diff = diffFlags(rows, other)[i + 1];
          return (
            <div key={row.label} className="border-t border-line py-2">
              <dt className="font-mono text-[10px] uppercase tracking-[.5px] text-faint">{row.label}</dt>
              <dd className={`mt-0.5 text-[13px] leading-snug ${diff ? "font-semibold text-signal" : "text-dim"}`}>
                {row.value ?? <span className="text-faint">—</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export default function Compare() {
  useSetPageTitle("COMPARE", "Two records, side by side");
  const [sp, setSp] = useSearchParams();
  const a = sp.get("a") ?? "";
  const b = sp.get("b") ?? "";
  const qa = useRecord(a);
  const qb = useRecord(b);
  const series = qa.data?.series;

  const set = (k: "a" | "b", id: string) => {
    const next = new URLSearchParams(sp);
    if (id) next.set(k, id);
    else next.delete(k);
    setSp(next, { replace: true });
  };

  const rowsA = useMemo(() => rowsOf(qa.data), [qa.data]);
  const rowsB = useMemo(() => rowsOf(qb.data), [qb.data]);

  return (
    <div data-screen="compare" style={{ animation: "fadeup .3s ease both" }}>
      <h1 className="mb-4 text-[19px] font-bold text-ink">Compare records</h1>
      <div className="mb-2 flex items-start gap-2">
        <Picker label="A" value={a} onPick={(id) => set("a", id)} />
        <AstryxScope className="mt-6 flex-none">
          <IconButton
            label="Swap A and B"
            tooltip="Swap"
            variant="secondary"
            isDisabled={!a && !b}
            onClick={() => { if (!a && !b) return; const n = new URLSearchParams(sp); n.set("a", b); n.set("b", a); if (!b) n.delete("a"); if (!a) n.delete("b"); setSp(n, { replace: true }); }}
            icon={<ArrowLeftRight size={16} />}
          />
        </AstryxScope>
        <Picker label="B" value={b} onPick={(id) => set("b", id)} />
      </div>
      {a && !b && series && (series.prev || series.next) && (
        <AstryxScope className="mb-4 flex flex-wrap gap-2">
          <span className="self-center font-mono text-[11px] text-faint">Same series:</span>
          {series.prev && (
            <Button label={series.prevTitle || series.prev} variant="secondary" size="sm" onClick={() => set("b", series.prev!)} icon={<ChevronLeft size={13} strokeWidth={2.25} aria-hidden="true" />} />
          )}
          {series.next && (
            <Button label={series.nextTitle || series.next} variant="secondary" size="sm" onClick={() => set("b", series.next!)} endContent={<ChevronRight size={13} strokeWidth={2.25} aria-hidden="true" />} />
          )}
        </AstryxScope>
      )}
      {(a || b) && (
        <div className="flex flex-col gap-6 md:flex-row">
          <Column id={a} rows={rowsA} other={rowsB} />
          <Column id={b} rows={rowsB} other={rowsA} />
        </div>
      )}
      {!a && !b && (
        <p className="mt-6 max-w-[520px] text-[14px] leading-[1.6] text-dim">
          Pick two records to compare field by field — handy for spotting redactions, renames and new
          summaries between releases. From a doc page, the compare button fills in A for you.
        </p>
      )}
    </div>
  );
}
