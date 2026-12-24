// Clips tab catalog (Hector 2026-12-24: "more ufo clips like from more
// sources in different tab"). Two kinds of clip, one list:
//
//  - archive: the archive's own video records (official tier), fetched live
//    from /api/records?type=video — never duplicated into this file, so the
//    tab grows with every ingest.
//  - youtube: a curated seed of external videos, EMBEDDED via
//    youtube-nocookie (never re-hosted). Every entry below was verified on
//    2026-12-24 against YouTube oEmbed (title + author channel match the
//    values here) and discovered from a primary/news page that embeds it
//    (congress.gov, NASA, House Oversight, Guardian, PBS, …). Do not add an
//    entry without that check — an invented or misattributed id is exactly
//    the failure this tab's tier labels exist to prevent.
//
// `date` is the event/release date the clip is about (a hearing date, the
// Pentagon release date, a recording date — the note says which), not
// necessarily the upload date. oEmbed does not return upload dates, so we
// never claim one.
//
// Credibility tiers, shown on every card, never hidden:
//  - official: uploaded by the government body itself (NASA, a House
//    committee), or an archive record mirrored from an official release.
//  - news: uploaded by a news outlet (its reporting/editing, not raw record).
//  - community: re-upload/archive channel — the underlying proceeding may be
//    official, but this copy is unverified by us. Labelled as such, always.
import { classifyInlineMedia } from "./inlineMedia";
import type { ListRecordCard } from "../api/types";

export type ClipTier = "official" | "news" | "community";

export const TIER_LABEL: Record<ClipTier, string> = {
  official: "Official",
  news: "News",
  community: "Community · unverified",
};

export interface Clip {
  /** Deep-link slug: /clips/<id>. Archive clips use the record id. */
  id: string;
  title: string;
  /** Who published this copy (channel / agency), shown on the card. */
  source: string;
  tier: ClipTier;
  /** Event/release date: YYYY-MM-DD, YYYY-MM or YYYY. */
  date: string;
  kind: "archive" | "youtube";
  youtubeId?: string;
  recordId?: string;
  thumb?: string | null;
  duration?: number | null;
  note: string;
}

type Seed = Omit<Clip, "kind">;
const yt = (s: Seed): Clip => ({ ...s, kind: "youtube" });

export const EXTERNAL_CLIPS: Clip[] = [
  yt({
    id: "house-uap-transparency-2025",
    title: "Restoring Public Trust Through UAP Transparency and Whistleblower Protection",
    source: "GOP Oversight (House Oversight)",
    tier: "official",
    date: "2025-09-09",
    youtubeId: "LBKRr5OvF6E",
    note: "Full House Oversight task-force hearing, including the Hellfire/orb video shown to Congress.",
  }),
  yt({
    id: "newsnation-hellfire-orb-2025",
    title: "New video allegedly shows UAP surviving Hellfire missile | House UAP hearing",
    source: "NewsNation",
    tier: "news",
    date: "2025-09-09",
    youtubeId: "IsCcEE-vrIk",
    note: "News cut of the orb/Hellfire footage presented at the 9 Sep 2025 hearing. Allegation, not an official determination.",
  }),
  yt({
    id: "nypost-hellfire-orb-2025",
    title: "Shocking Radar Footage Shows Hellfire Missile Fired by US Military BOUNCE OFF UFO Over Ocean",
    source: "New York Post",
    tier: "news",
    date: "2025-09-09",
    youtubeId: "WRHez7OXCS8",
    note: "Tabloid cut of the same hearing footage — headline is the outlet's, not a finding.",
  }),
  yt({
    id: "house-exposing-the-truth-2024",
    title: "Unidentified Anomalous Phenomena: Exposing the Truth",
    source: "GOP Oversight (House Oversight)",
    tier: "official",
    date: "2024-11-13",
    youtubeId: "kT2iWKZr0qA",
    note: "Full joint-subcommittee hearing: Elizondo, Gallaudet, Shellenberger, Gold.",
  }),
  yt({
    id: "nbc-aaro-historical-report-2024",
    title: "Pentagon report says no evidence of UFO cover-up by U.S.",
    source: "NBC News",
    tier: "news",
    date: "2024-03-08",
    youtubeId: "kHptzcaoOng",
    note: "Coverage of AARO's Historical Record Report Vol. I release.",
  }),
  yt({
    id: "nasa-uap-report-briefing-2023",
    title: "Media Briefing Unidentified Anomalous Phenomena Independent Study Report",
    source: "NASA Science",
    tier: "official",
    date: "2023-09-14",
    youtubeId: "eoY2sGo7ZiY",
    note: "NASA's own briefing on its independent study team's final report.",
  }),
  yt({
    id: "ap-nasa-ufo-report-2023",
    title: "LIVE | NASA discusses UFO report",
    source: "Associated Press",
    tier: "news",
    date: "2023-09-14",
    youtubeId: "A7AL5Fv156Y",
    note: "AP's live coverage of the same NASA report briefing.",
  }),
  yt({
    id: "house-oversight-uap-hearing-2023",
    title: "Subcommittee on National Security, the Border, and Foreign Affairs Hearing",
    source: "GOP Oversight (House Oversight)",
    tier: "official",
    date: "2023-07-26",
    youtubeId: "KQ7Dw-739VY",
    note: "The Grusch / Graves / Fravor hearing, full official recording.",
  }),
  yt({
    id: "pbs-ufo-congressional-hearing-2023",
    title: "WATCH LIVE: UFO congressional hearing explores unexplained aerial phenomena",
    source: "PBS NewsHour",
    tier: "news",
    date: "2023-07-26",
    youtubeId: "Glw76YKuWCY",
    note: "PBS NewsHour's broadcast of the 26 Jul 2023 House hearing.",
  }),
  yt({
    id: "nasa-uap-public-meeting-2023",
    title: "Public Meeting on Unidentified Anomalous Phenomena (Official NASA Broadcast)",
    source: "NASA Video",
    tier: "official",
    date: "2023-05-31",
    youtubeId: "bQo08JRY0iM",
    note: "NASA UAP independent study team's public meeting, official broadcast.",
  }),
  yt({
    id: "senate-aaro-hearing-2023-blackvault",
    title: "Unidentified Anomalous Phenomena (UAP) Public Hearing - In Full - April 19, 2023",
    source: "Inside The Black Vault",
    tier: "community",
    date: "2023-04-19",
    youtubeId: "aeklY8d9V0I",
    note: "Senate Armed Services AARO hearing (Kirkpatrick) — a community archive's re-upload of the official proceeding, not the Senate's own channel. Treat this copy as unverified.",
  }),
  yt({
    id: "house-intelligence-uap-hearing-2022",
    title: "Open C3 Subcommittee Hearing on Unidentified Aerial Phenomena",
    source: "House Intelligence",
    tier: "official",
    date: "2022-05-17",
    youtubeId: "aSDweUbGBow",
    note: "First open congressional UAP hearing in over 50 years: Moultrie and Bray, with sensor video shown to the committee.",
  }),
  yt({
    id: "60-minutes-navy-pilots-2021",
    title: "Navy pilots describe encounters with UFOs",
    source: "60 Minutes",
    tier: "news",
    date: "2021-05",
    youtubeId: "ZBtMbBPzqHY",
    note: "CBS 60 Minutes segment with the Nimitz and East Coast Navy pilots.",
  }),
  yt({
    id: "pbs-tic-tac-pilot-2021",
    title: "WATCH: Navy pilot describes encounter with 'Tic Tac'  shaped unidentified flying object",
    source: "PBS NewsHour",
    tier: "news",
    date: "2021-05",
    youtubeId: "zlrz84nEXtk",
    note: "Lt. Cmdr. Alex Dietrich on the 2004 Nimitz encounter.",
  }),
  yt({
    id: "guardian-pentagon-ufo-videos-2020",
    title: "Pentagon officially releases 'UFO' videos",
    source: "Guardian News",
    tier: "news",
    date: "2020-04-27",
    youtubeId: "auITEKd4sjA",
    note: "Guardian coverage of the DoD's official release of the three Navy videos.",
  }),
  yt({
    id: "military-times-pentagon-footage-2020",
    title: "Pentagon releases military footage of UFOs",
    source: "Military Times",
    tier: "news",
    date: "2020-04-27",
    youtubeId: "iGz51uzdQNc",
    note: "Military Times cut of the officially released Navy footage.",
  }),
  yt({
    id: "twz-flir-2004",
    title: "FLIR",
    source: "TWZ (The War Zone)",
    tier: "news",
    date: "2004-11-14",
    youtubeId: "vWGd7B3IHWg",
    note: "The 2004 Nimitz 'Tic Tac' infrared clip (recorded 14 Nov 2004; officially released by DoD 27 Apr 2020). The archive's own copy is in the Official filter.",
  }),
  yt({
    id: "twz-gimbal-2015",
    title: "GIMBAL",
    source: "TWZ (The War Zone)",
    tier: "news",
    date: "2015-01-21",
    youtubeId: "4fiv-EUrhMM",
    note: "East Coast Navy infrared clip (recorded Jan 2015; officially released by DoD 27 Apr 2020).",
  }),
  yt({
    id: "twz-gofast-2015",
    title: "GOFAST",
    source: "TWZ (The War Zone)",
    tier: "news",
    date: "2015-01-21",
    youtubeId: "6ucDIdX0Z4U",
    note: "East Coast Navy infrared clip (recorded Jan 2015; officially released by DoD 27 Apr 2020; AARO later assessed it as parallax).",
  }),
];

/** Archive video record → clip. Official tier: mirrored from the releasing
 *  agency's own publication (war.gov / AARO / …), agency shown as source. */
export function archiveClip(r: ListRecordCard): Clip {
  return {
    id: r.id,
    title: r.title,
    source: r.agency || r.archive,
    tier: "official",
    date: r.incident_date || r.doc_date || "",
    kind: "archive",
    recordId: r.id,
    thumb: r.thumb,
    duration: r.duration ?? null,
    note: r.summary || "",
  };
}

/** The only embed URL a clip may ever produce: youtube-nocookie, from a
 *  validated id (same allowlist as forum inline media). Null = do not embed. */
export function clipEmbedUrl(clip: Clip): string | null {
  if (clip.kind !== "youtube" || !clip.youtubeId) return null;
  const m = classifyInlineMedia(`https://www.youtube.com/watch?v=${clip.youtubeId}`);
  return m?.kind === "youtube" ? m.embedUrl : null;
}

export const clipWatchUrl = (clip: Clip): string | null =>
  clip.kind === "youtube" && clip.youtubeId ? `https://www.youtube.com/watch?v=${clip.youtubeId}` : null;

export const clipHref = (clip: Clip): string => `/clips/${encodeURIComponent(clip.id)}`;

export interface ClipFilters {
  tier: ClipTier | "all";
  source: string; // "all" or an exact source label
  year: string; // "all" or YYYY
  sort: "new" | "old";
}

/** URL = state: filters live in ?tier=&source=&year=&sort=, defaults omitted. */
export function parseClipFilters(sp: URLSearchParams): ClipFilters {
  const tier = sp.get("tier");
  const year = sp.get("year") ?? "";
  return {
    tier: tier === "official" || tier === "news" || tier === "community" ? tier : "all",
    source: sp.get("source") || "all",
    year: /^\d{4}$/.test(year) ? year : "all",
    sort: sp.get("sort") === "old" ? "old" : "new",
  };
}

export function clipYear(clip: Clip): string {
  const m = clip.date.match(/\d{4}/);
  return m ? m[0] : "";
}

/** Pure filter+sort. Undated clips sort last either way; title breaks ties
 *  so the order is stable across renders. */
export function filterClips(clips: Clip[], f: ClipFilters): Clip[] {
  const out = clips.filter(
    (c) =>
      (f.tier === "all" || c.tier === f.tier) &&
      (f.source === "all" || c.source === f.source) &&
      (f.year === "all" || clipYear(c) === f.year),
  );
  const key = (c: Clip) => (c.date ? c.date.padEnd(10, "-00") : "");
  out.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (!ka || !kb) return ka ? -1 : kb ? 1 : a.title.localeCompare(b.title);
    const d = ka < kb ? -1 : ka > kb ? 1 : 0;
    return (f.sort === "new" ? -d : d) || a.title.localeCompare(b.title);
  });
  return out;
}

export const clipSources = (clips: Clip[]): string[] =>
  [...new Set(clips.map((c) => c.source))].sort((a, b) => a.localeCompare(b));

export const clipYears = (clips: Clip[]): string[] =>
  [...new Set(clips.map(clipYear).filter(Boolean))].sort().reverse();
