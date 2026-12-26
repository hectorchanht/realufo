// /clips — UFO clips from more sources (Hector 2026-12-24), a tab of its
// own next to Shorts (which stays the 9:16 social player). One grid mixing:
//   - the archive's own video records (Official tier, live from the API), and
//   - a curated external seed (lib/clips.ts) embedded via youtube-nocookie
//     sandboxed iframes — never re-hosted, nothing loads from YouTube until
//     the visitor taps play.
// Every card carries its source, date and credibility tier (Official / News /
// Community · unverified). Filters + sort are URL state (?tier=&source=&
// year=&sort=); /clips/:id is the shareable deep link for one clip (featured
// player on top, grid below), with worker-side OG/meta for the share card.
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Play } from "lucide-react";
import { useRecords } from "../api/queries";
import { useSetPageTitle } from "../lib/pageTitle";
import {
  EXTERNAL_CLIPS, TIER_LABEL, archiveClip, clipEmbedUrl, clipHref, clipSources,
  clipWatchUrl, clipYears, filterClips, parseClipFilters,
  type Clip, type ClipTier,
} from "../lib/clips";

const TIER_STYLE: Record<ClipTier, string> = {
  official: "border-signal/60 text-signal",
  news: "border-line2 text-dim",
  community: "border-amber-500/70 text-amber-500",
};

export function TierBadge({ tier }: { tier: ClipTier }) {
  return (
    <span
      data-tier={tier}
      className={`inline-block max-w-full truncate rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[.4px] ${TIER_STYLE[tier]}`}
    >
      {TIER_LABEL[tier]}
    </span>
  );
}

const fmtDur = (s?: number | null) =>
  s && s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "";

/** Inline player: poster/placeholder first, media only after an explicit tap. */
export function ClipPlayer({ clip, autoOpen = false }: { clip: Clip; autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen);
  const embed = clipEmbedUrl(clip);
  if (open && clip.kind === "youtube" && embed) {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-[10px] border border-line2 bg-black">
        <iframe
          src={`${embed}?autoplay=1&rel=0`}
          title={clip.title}
          loading="lazy"
          allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          className="h-full w-full border-0"
        />
      </div>
    );
  }
  if (open && clip.kind === "archive" && clip.recordId) {
    return (
      <video
        src={`/api/file/${encodeURIComponent(clip.recordId)}`}
        poster={clip.thumb ?? undefined}
        controls
        autoPlay
        playsInline
        preload="metadata"
        aria-label={clip.title}
        className="aspect-video w-full overflow-hidden rounded-[10px] border border-line2 bg-black object-contain"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={`Play: ${clip.title}`}
      className="btn btn-media group relative aspect-video w-full bg-black text-left"
    >
      {clip.thumb ? (
        <img src={clip.thumb} alt="" loading="lazy" className="h-full w-full object-cover opacity-90" />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-4 text-center font-mono text-[11px] uppercase tracking-[.6px] text-faint">
          {clip.source}
        </span>
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 text-white transition-transform group-active:scale-90">
          <Play size={20} aria-hidden="true" />
        </span>
      </span>
      {fmtDur(clip.duration) && (
        <span className="absolute bottom-2 right-2 rounded-[7px] bg-black/65 px-2 py-0.5 font-mono text-[10px] text-white">
          {fmtDur(clip.duration)}
        </span>
      )}
    </button>
  );
}

function ClipCard({ clip }: { clip: Clip }) {
  return (
    <article data-clip={clip.id} className="min-w-0 rounded-[14px] border border-line bg-surface p-3">
      <ClipPlayer clip={clip} />
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
        <TierBadge tier={clip.tier} />
        <span className="min-w-0 truncate font-mono text-[11px] text-faint">
          {clip.source}
          {clip.date ? ` · ${clip.date}` : ""}
        </span>
      </div>
      <h3 className="mt-1 line-clamp-2 text-[14px] font-bold leading-[1.35] text-ink">
        <Link to={clipHref(clip)} className="hover:underline">{clip.title}</Link>
      </h3>
      {clip.note && <p className="mt-1 line-clamp-3 text-[12.5px] leading-[1.5] text-dim">{clip.note}</p>}
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
        <Link to={clipHref(clip)} className="text-signal hover:underline">Open clip →</Link>
        {clip.kind === "archive" && clip.recordId && (
          <Link to={`/doc/${encodeURIComponent(clip.recordId)}`} className="text-signal hover:underline">
            Archive file {clip.recordId} →
          </Link>
        )}
        {clipWatchUrl(clip) && (
          <a href={clipWatchUrl(clip)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-signal hover:underline">
            Watch at source <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

function ShareClip({ clip }: { clip: Clip }) {
  const [copied, setCopied] = useState(false);
  const url = `https://realufo.org${clipHref(clip)}`;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[12.5px] text-signal active:scale-[.97]"
      onClick={/* design-lint: skip T28 — local: clipboard write, instant, label flips to Link copied */ async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch { /* clipboard unavailable */ }
      }}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? "Link copied" : "Copy clip link"}
    </button>
  );
}

const chip = (active: boolean) =>
  `max-w-full truncate rounded-full border px-3 py-1.5 font-mono text-[11px] active:scale-[.96] ${
    active ? "border-signal text-signal" : "border-line2 text-dim"
  }`;

export default function Clips() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const filters = parseClipFilters(sp);
  useSetPageTitle("CLIPS", "UFO clips from the archive and beyond — every source labelled");

  // The archive's own videos (official tier). API caps a page at 100; two
  // pages cover the current catalogue and the count line says the real total.
  const page1 = useRecords({ type: "video", limit: 100, offset: 0 });
  const page2 = useRecords({ type: "video", limit: 100, offset: 100 });
  const archive = useMemo(
    () => [...(page1.data?.records ?? []), ...(page2.data?.records ?? [])].map(archiveClip),
    [page1.data, page2.data],
  );
  const all = useMemo(() => [...EXTERNAL_CLIPS, ...archive], [archive]);
  const shown = useMemo(() => filterClips(all, filters), [all, filters]);
  const featured = id ? all.find((c) => c.id === id) : undefined;
  const archiveTotal = page1.data?.count;

  const setFilter = (key: string, value: string) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "all" || (key === "sort" && value === "new")) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );

  return (
    <div data-screen="clips" className="mx-auto max-w-[1100px]">
      <h1 className="font-mono text-[15px] font-bold text-ink">CLIPS</h1>
      <p className="mb-1 mt-1 max-w-[720px] text-[13.5px] leading-[1.6] text-dim">
        UFO clips from more sources, in one place: the archive's own officially
        released videos, plus hearings, NASA briefings and news coverage
        embedded from their publishers. Nothing external is re-hosted here.
      </p>
      <p className="mb-4 max-w-[720px] text-[12.5px] leading-[1.55] text-faint">
        Every clip is labelled by credibility: <strong>Official</strong> = the
        government body itself, <strong>News</strong> = a news outlet's cut,{" "}
        <strong>Community · unverified</strong> = a re-upload we have not
        verified. A label is about the copy, not a verdict on what it shows.
      </p>

      {id && !featured && !page1.isLoading && (
        <p className="mb-4 rounded-lg border border-line p-3 text-[13px] text-dim">
          No clip called “{id}”. It may have been removed — the full list is below.
        </p>
      )}
      {featured && (
        <section data-featured-clip={featured.id} className="mb-6 min-w-0">
          <ClipPlayer clip={featured} autoOpen />
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            <TierBadge tier={featured.tier} />
            <span className="font-mono text-[11px] text-faint">
              {featured.source}
              {featured.date ? ` · ${featured.date}` : ""}
            </span>
            <ShareClip clip={featured} />
          </div>
          <h2 className="mt-2 text-[17px] font-bold leading-[1.35] text-ink">{featured.title}</h2>
          {featured.note && <p className="mt-1 max-w-[720px] text-[13px] leading-[1.6] text-dim">{featured.note}</p>}
          {featured.tier === "community" && (
            <p className="mt-2 max-w-[720px] rounded-lg border border-amber-500/60 p-3 text-[12.5px] leading-[1.55] text-dim">
              Community copy — unverified. Prefer the publisher's own upload where one exists.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-x-3 text-[12.5px]">
            {featured.kind === "archive" && featured.recordId && (
              <Link to={`/doc/${encodeURIComponent(featured.recordId)}`} className="text-signal hover:underline">
                Archive file {featured.recordId} →
              </Link>
            )}
            {clipWatchUrl(featured) && (
              <a href={clipWatchUrl(featured)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-signal hover:underline">
                Watch at source <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            <Link to="/clips" className="text-signal hover:underline">All clips →</Link>
          </div>
        </section>
      )}

      <div className="mb-2 flex gap-2 overflow-x-auto pb-1 [&>*]:flex-none" role="group" aria-label="Credibility tier">
        {(["all", "official", "news", "community"] as const).map((t) => (
          <button key={t} type="button" className={chip(filters.tier === t)} aria-pressed={filters.tier === t} onClick={() => setFilter("tier", t)}>
            {t === "all" ? "All tiers" : TIER_LABEL[t]}
          </button>
        ))}
        <button type="button" className={chip(filters.sort === "old")} aria-pressed={filters.sort === "old"} onClick={() => setFilter("sort", filters.sort === "old" ? "new" : "old")}>
          {filters.sort === "old" ? "Oldest first" : "Newest first"}
        </button>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-faint">
          Source
          <select
            aria-label="Source"
            value={filters.source}
            onChange={(e) => setFilter("source", e.target.value)}
            className="max-w-[220px] truncate rounded-lg border border-line2 bg-surface px-2 py-1.5 text-[12px] text-ink"
          >
            <option value="all">All sources</option>
            {clipSources(all).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 font-mono text-[11px] text-faint">
          Year
          <select
            aria-label="Year"
            value={filters.year}
            onChange={(e) => setFilter("year", e.target.value)}
            className="rounded-lg border border-line2 bg-surface px-2 py-1.5 text-[12px] text-ink"
          >
            <option value="all">All years</option>
            {clipYears(all).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>

      <p className="mb-3 font-mono text-[11px] text-faint" aria-live="polite">
        {shown.length} clips
        {archiveTotal != null ? ` · ${archiveTotal} archive videos + ${EXTERNAL_CLIPS.length} external` : ""}
        {page1.isLoading ? " · loading archive videos…" : ""}
      </p>
      {page1.isError && (
        <p className="mb-3 text-[13px] text-dim">
          Archive videos couldn't load just now — external clips below still work.{" "}
          <button type="button" className="text-signal underline" onClick={() => void page1.refetch()}>Retry</button>
        </p>
      )}
      {shown.length === 0 ? (
        <p className="text-[13px] text-dim">No clips match those filters.</p>
      ) : (
        <div className="grid gap-3 min-[700px]:grid-cols-2 min-[1050px]:grid-cols-3">
          {shown.map((c) => (
            <ClipCard key={`${c.kind}-${c.id}`} clip={c} />
          ))}
        </div>
      )}
    </div>
  );
}
