// Feed screen. Ported from realufo-handoff/RealUFO.dc.html lines 112-164
// (the `showFeed` branch of `data-screenpad`) minus the LIVE ticker: "◆ Trending
// threads" ThreadRow list + "all boards ›" (moved to the top), the "◆ Hot right now"
// DocCard grid, and the "91,808 FILES · 15 ARCHIVES" archive CTA card.
//
// This component renders ONLY that screen content — AppShell (Task 14) owns
// the app frame, AppBar, and nav, and mounts this inside its `<Outlet/>`
// (itself inside `data-screenpad`); the router wires `/` -> Feed (router.tsx).
//
// Data: `useBootstrap()` for `ticker` (+ `stats` for the archive CTA's file
// count), `useFeed()` for `featured`/`hot`. Both default to `[]` when the
// query hasn't resolved yet (or errored) so nothing here ever indexes into
// `undefined` — see FRONTEND-CONTEXT.md's query-hooks contract.
//
// Loading: the section headers/CTA are always-rendered static markup (so the
// screen never looks structurally empty); the grid shows card-sized
// placeholders and the thread list row-sized placeholders while
// `useFeed()`'s *initial* fetch is still in flight (`isLoading` — true only before the first settle, so a failed
// fetch still falls through to the graceful "map over an empty array"
// branch instead of loading forever).
//
// Grid: the prototype's responsive `[data-grid]` columns
// ([data-device=mobile] -> `1fr 1fr`, [data-device=desktop] -> auto-fill
// minmax(210px,1fr) — lines 48/53) aren't backed by a `data-device` attribute
// anywhere in this app (AppShell picks layout via `useMediaQuery`, not a data
// attribute+global CSS selector) — reproduced here as literal Tailwind
// classes at the same 900px breakpoint AppShell itself uses, with the
// `data-grid` attribute kept for markup parity.
import { Link } from "react-router-dom";
import { HOME_ARE_REAL, HOME_CASES, HOME_INTRO, HOME_START_HERE, HOME_STATS_FALLBACK, HOME_STATS_SLOT, type Seg } from "../../../worker/lib/home";
import { useBootstrap, useFeed, useHubs } from "../api/queries";
import type { HubSummary, Short } from "../api/types";
import { DocCard } from "../components/DocCard";
import { LoadError } from "../components/LoadError";
import { ShortsRow, shortHref } from "../components/ShortsRow";
import { StrangeDocsSection } from "../components/StrangeDocs";
import { ThreadRow } from "../components/ThreadRow";
import { useLang } from "../lib/lang";
import { useSetPageTitle } from "../lib/pageTitle";

// Homepage prose segments (worker/lib/home.ts, shared with the SSR
// pre-render): strings render as text with the {{STATS}} slot filled by
// the live counts, link segments render as router links.
function Segs({ segs, stats }: { segs: Seg[]; stats?: string }) {
  return (
    <>
      {segs.map((s, i) =>
        typeof s === "string" ? (
          <span key={i}>{s.split(HOME_STATS_SLOT).join(stats ?? HOME_STATS_FALLBACK)}</span>
        ) : s.a.startsWith("/") ? (
          <Link key={i} to={s.a} className="text-signal underline decoration-dotted underline-offset-2">
            {s.t}
          </Link>
        ) : (
          <a key={i} href={s.a} className="text-signal underline decoration-dotted underline-offset-2">
            {s.t}
          </a>
        ),
      )}
    </>
  );
}

// Intro block at the top of the feed: what this archive is and how to
// use it. The figures come from bootstrap stats + hub counts — the same
// live numbers the archive CTA below shows; until they resolve, the
// stats slot falls back to a number-free line (no fake numbers).
function HomeIntro({ stats }: { stats?: string }) {
  return (
    <section aria-labelledby="feed-intro" className="mb-6">
      <h2 id="feed-intro" className="mx-0.5 mb-3 font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
        ◆ The declassified archive
      </h2>
      <div className="flex flex-col gap-2.5">
        {HOME_INTRO.map((p, i) => (
          <p key={i} className="text-[14px] leading-[1.65] text-dim">
            <Segs segs={p} stats={stats} />
          </p>
        ))}
      </div>
    </section>
  );
}

// "Start here" light-guide (Dawn 入門容易，光點引導唔強制): three
// representative cases at the very top so a first-time visitor
// knows where to begin. A pulsing signal dot marks the path; every card
// is one tap into the case, and nothing else on the page is gated or
// moved behind it. Copy is shared with the SSR pre-render (lib/home.ts).
function StartHere() {
  return (
    <section aria-labelledby="feed-start-here" className="mb-6">
      <h2 id="feed-start-here" className="mx-0.5 mb-1 font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
        ◆ Start here
      </h2>
      <p className="mx-0.5 mb-3 text-[13px] leading-[1.5] text-dim">
        New to the files? Three cases, one tap each — no account needed.
      </p>
      <ol className="grid gap-2 min-[900px]:grid-cols-3 min-[900px]:gap-3">
        {HOME_START_HERE.map((c, i) => (
          <li key={c.slug} className="min-w-0">
            <Link
              to={`/case/${c.slug}`}
              className="flex min-h-[44px] items-start gap-2.5 rounded-[14px] border border-line bg-surface p-3.5 hover:border-signal active:scale-[.99]"
            >
              <span aria-hidden="true" className="relative mt-1 flex h-2.5 w-2.5 flex-none">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-signal" />
              </span>
              <span className="min-w-0">
                <span className="block break-words text-[14px] font-bold leading-[1.35] text-ink">
                  {i + 1}. {c.name}
                </span>
                <span className="mt-1 block break-words text-[13px] leading-[1.5] text-dim">{c.hook}</span>
                <span className="mt-1.5 block font-mono text-[11px] text-signal">Read the case →</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

// The short "are UFOs real" answer (the full version lives on /real-ufo)
// plus the strongest case files with the one-paragraph version of each —
// same copy as the SSR pre-render.
function HomeGuide() {
  return (
    <>
      <section aria-labelledby="feed-real" className="mb-6">
        <h2 id="feed-real" className="mx-0.5 mb-3 font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
          ◆ Are UFOs real?
        </h2>
        <p className="text-[14px] leading-[1.65] text-dim">
          <Segs segs={HOME_ARE_REAL} />
        </p>
      </section>

      <section aria-labelledby="feed-strongest" className="mb-6">
        <div className="mx-0.5 mb-3 flex items-baseline justify-between">
          <h2 id="feed-strongest" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
            ◆ Strongest cases
          </h2>
          <Link to="/cases" className="font-mono text-[11px] text-signal">
            all cases ›
          </Link>
        </div>
        <ul className="flex flex-col gap-3.5">
          {HOME_CASES.map((c) => (
            <li key={c.slug}>
              <Link to={`/case/${c.slug}`} className="text-[14px] font-semibold text-ink">
                {c.name}
              </Link>
              <p className="mt-0.5 text-[13.5px] leading-[1.6] text-dim">{c.blurb}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// Neutral copy shown until bootstrap's `stats` resolve (no fake numbers).
const FALLBACK_STATS_LINE = "◆ THE DECLASSIFIED ARCHIVE";

function statsLine(stats?: { records?: number; archives?: number }): string {
  if (!stats || stats.records == null || stats.archives == null) return FALLBACK_STATS_LINE;
  return `◆ ${stats.records.toLocaleString()} FILES · ${stats.archives.toLocaleString()} ARCHIVES`;
}

// Hub entry points on the home page: every release, then the biggest
// agencies and locations. Hidden until /api/hubs answers (or if it's empty).
function BrowseStrip() {
  const hubs = useHubs().data?.hubs ?? [];
  const top = (kind: HubSummary["kind"], n: number) =>
    hubs.filter((h) => h.kind === kind).sort((a, b) => b.count - a.count).slice(0, n);
  const chips = [...hubs.filter((h) => h.kind === "release"), ...top("agency", 4), ...top("location", 4)];
  if (!chips.length) return null;
  return (
    <section aria-labelledby="feed-browse" className="mb-6">
      <div className="mx-0.5 mb-3 flex items-baseline justify-between">
        <h2 id="feed-browse" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
          ◆ Browse the files
        </h2>
        <Link to="/browse" className="font-mono text-[11px] text-signal">
          see all ›
        </Link>
      </div>
      <div data-scroll className="flex gap-2 overflow-x-auto pb-1 [&>*]:flex-none">
        {chips.map((h) => (
          <Link
            key={`${h.kind}/${h.slug}`}
            to={`/${h.kind}/${h.slug}`}
            className="tag"
          >
            {/* "Release 06 · 18 Sep 2026" → "Release 06": the date makes six release chips stack one per row on phones */}
            {h.kind === "release" ? h.label.split(" · ")[0] : h.label} · {h.count}
          </Link>
        ))}
      </div>
    </section>
  );
}

// "Short clips" row: the 9:16 Shorts we post to social (showcase Shorts first,
// title already burned in), muted + looping, each playing only while ≥60% on
// screen; a tap opens the Shorts player. "all clips ›" goes to the Archive's
// Shorts tab (/archive?type=shorts — "shorts" isn't a record kind, it swaps the
// grid for the Shorts grid). Hidden once the feed has answered with no clips.
function ClipCarousel({ clips, loading }: { clips: Short[]; loading: boolean }) {
  if (!loading && !clips.length) return null;
  return (
    <section aria-labelledby="feed-clips" className="mb-6">
      <div className="mx-0.5 mb-3 flex items-baseline justify-between">
        <h2 id="feed-clips" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
          ◆ Short clips
        </h2>
        <Link to="/archive?type=shorts" className="font-mono text-[11px] text-signal">
          all clips ›
        </Link>
      </div>
      <ShortsRow shorts={clips} loading={loading} href={(s) => shortHref(s)} />
    </section>
  );
}

export function Feed() {
  // AppBar title — prototype's `titles.feed` (RealUFO.dc.html:566).
  useSetPageTitle("REALUFO", "Declassified UAP archive + forum");
  const { t } = useLang();

  const { data: boot } = useBootstrap();
  const { data: feed, isLoading: feedLoading, isError, error, refetch } = useFeed();
  const { data: hubsData } = useHubs();
  const feedFailed = isError && !feed;

  const featured = feed?.featured ?? [];
  const hot = feed?.hot ?? [];
  const cases = boot?.cases ?? [];

  // Live figures for the intro block: bootstrap's record/archive counts
  // (the same numbers the archive CTA shows) + the release-tranche count
  // from the hub list. Undefined until they resolve — the intro then
  // renders its number-free fallback line instead of guessing.
  const tranches = hubsData?.hubs.filter((h) => h.kind === "release").length ?? 0;
  const bs = boot?.stats;
  const introStats =
    bs?.records != null
      ? `${bs.records.toLocaleString()} records · ${(bs.archives ?? 0).toLocaleString()} archives${tranches ? ` · ${tranches} release tranches` : ""}`
      : undefined;

  return (
    <div data-screen="feed" className="animate-[fadeup_.4s_ease_both]">
      <StartHere />

      <HomeIntro stats={introStats} />

      {feedFailed ? null : <ClipCarousel clips={feed?.clips ?? []} loading={feedLoading} />}

      <section aria-labelledby="feed-hot" className="mb-6">
        <div className="mx-0.5 mb-3 flex items-baseline justify-between">
          <h2 id="feed-hot" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
            ◆ Hot right now
          </h2>
          <Link to="/archive?type=video" className="font-mono text-[11px] text-signal">
            all videos ›
          </Link>
        </div>
        <div
          data-grid
          aria-busy={feedLoading}
          className="grid grid-flow-row-dense grid-cols-2 gap-3 min-[900px]:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]"
        >
          {feedLoading
            ? // Card-sized shimmer placeholders (the feed returns 6): reserving the grid's height
              // keeps everything below it from jumping when /api/feed lands (was CLS 0.47).
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} aria-hidden="true" className="skel overflow-hidden rounded-[15px] border border-line">
                  <div className="aspect-[4/3] border-b border-line bg-bg2" />
                  <div className="flex h-[100px] flex-col gap-2 p-3">
                    <div className="h-3 w-3/4 rounded bg-surface2" />
                    <div className="h-3 w-1/2 rounded bg-surface2" />
                    <div className="mt-auto h-2.5 w-1/3 rounded bg-surface2" />
                  </div>
                </div>
              ))
            : feedFailed
            ? <div className="col-span-full"><LoadError error={error} onRetry={() => void refetch()} /></div>
            : featured.map((record) => (
                // All six fit in about one phone screen and any of them can be the LCP
                // image (PageSpeed picked card 5 when only the first four were eager).
                <DocCard key={record.id} record={record} variant="feed" priority />
              ))}
        </div>
      </section>

      <div className="mx-0.5 mb-3 flex items-baseline justify-between">
        <div className="font-pixel text-[9px] uppercase tracking-[1px] text-faint">◆ Trending threads</div>
        <Link to="/boards" className="font-mono text-[11px] text-signal">
          all boards ›
        </Link>
      </div>
      {feedFailed ? null : (
        <div aria-busy={feedLoading} className="mb-6 flex flex-col gap-2">
          {feedLoading
            ? // Row-sized shimmer placeholders (the feed returns 4): this list sits above the
              // card grid, so a one-line loader here would shove the grid down on load.
              Array.from({ length: 4 }, (_, i) => (
                <div key={i} aria-hidden="true" className="skel h-[136px] rounded-[14px] border border-line" />
              ))
            : hot.map((thread) => <ThreadRow key={thread.id} thread={thread} />)}
        </div>
      )}

      <BrowseStrip />

      <HomeGuide />

      {cases.length > 0 && (
        <section aria-labelledby="feed-cases" className="mb-6">
          <div className="mx-0.5 mb-3 flex items-baseline justify-between">
            <h2 id="feed-cases" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
              ◆ Cold cases
            </h2>
            <Link to="/cases" className="font-mono text-[11px] text-signal">
              see all ›
            </Link>
          </div>
          <div data-scroll className="flex gap-2 overflow-x-auto pb-1 [&>*]:flex-none">
            {cases.slice(0, 6).map((c) => (
              <Link
                key={c.slug}
                to={`/case/${c.slug}`}
                className="tag"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="px-4 pb-4 pt-4">
          <div className="mb-2 font-pixel text-[9px] tracking-[1px] text-dim">{statsLine(boot?.stats)}</div>
          <div className="text-[14px] font-medium leading-[1.5] text-ink">
            Every declassified record, mirrored offline. Read the file, then argue about it — anonymously or not.
          </div>
          <Link
            to="/archive"
            className="mt-4 inline-flex items-center gap-2 rounded-[11px] bg-signal px-4 py-3 font-mono text-[12px] font-bold tracking-[.5px] text-on-signal active:scale-[.97]"
          >
            BROWSE THE ARCHIVE →
          </Link>
        </div>
      </div>

      {/* StrangeDocs sister archive (Hector 2026-12-24): verified records
          only, below the archive content, never in main nav. */}
      <StrangeDocsSection />

      {/* Funnel: own-site link to the citizen skywatch gear guide
          (watchthenight.com). Tasteful closer for the home page — the
          archive is about evidence; looking up yourself is the next step. */}
      <section aria-labelledby="feed-funnel" className="mt-6 overflow-hidden rounded-2xl border border-line">
        <div className="px-4 pb-4 pt-4">
          <h2 id="feed-funnel" className="mb-2 font-pixel text-[9px] tracking-[1px] text-faint">
            ◆ {t("funnel.heading")}
          </h2>
          <div className="text-[14px] font-medium leading-[1.5] text-ink">{t("funnel.body")}</div>
          <a
            href="https://watchthenight.com"
            className="mt-4 inline-flex items-center gap-2 rounded-[11px] border border-signal px-4 py-3 font-mono text-[12px] font-bold tracking-[.5px] text-signal active:scale-[.97]"
          >
            {t("funnel.cta")}
          </a>
        </div>
      </section>
    </div>
  );
}

export default Feed;
