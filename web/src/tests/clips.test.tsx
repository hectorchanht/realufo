// Clips tab (Hector 2026-12-24): tier labelling, embed safety (nocookie +
// sandbox, nothing loads before tap), URL-state filters, deep links.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderAppAt } from "./util";
import { api } from "../api/client";
import {
  EXTERNAL_CLIPS, TIER_LABEL, archiveClip, clipEmbedUrl, filterClips, parseClipFilters,
} from "../lib/clips";
import { activeTabForPath, parentPath } from "../components/navItems";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn() },
}));

const ARCHIVE_VIDEO = {
  id: "AARO-956955", archive: "aaro", agency: "AARO", title: "Navy 2021 Flyby video",
  summary: "Fleeting pass.", kind: "video", redacted: 0, thumb: "https://assets.realufo.org/t.jpg",
  duration: 10, location: "", incident_date: "2021", doc_date: "2024",
};

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path.startsWith("/api/records")) return { count: 1, records: path.includes("offset=100") ? [] : [ARCHIVE_VIDEO] };
    if (path.startsWith("/api/bootstrap"))
      return { archives: [], boards: [], cases: [], stats: {}, ticker: [], sightings: [], features: {} };
    return {};
  });
});

describe("clip catalog", () => {
  it("every external clip is tier-labelled with source, date and a valid YouTube id", () => {
    expect(EXTERNAL_CLIPS.length).toBeGreaterThanOrEqual(12);
    const ids = new Set<string>();
    for (const c of EXTERNAL_CLIPS) {
      expect(TIER_LABEL[c.tier], c.id).toBeTruthy();
      expect(c.source.length, c.id).toBeGreaterThan(0);
      expect(c.date, c.id).toMatch(/^\d{4}(-\d{2}){0,2}$/);
      expect(c.youtubeId, c.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(ids.has(c.id), `duplicate slug ${c.id}`).toBe(false);
      ids.add(c.id);
    }
    // All three tiers are represented, community clearly labelled unverified.
    expect(new Set(EXTERNAL_CLIPS.map((c) => c.tier))).toEqual(new Set(["official", "news", "community"]));
    expect(TIER_LABEL.community).toMatch(/unverified/i);
  });

  it("embed URL is youtube-nocookie only, built from a validated id", () => {
    for (const c of EXTERNAL_CLIPS)
      expect(clipEmbedUrl(c)).toBe(`https://www.youtube-nocookie.com/embed/${c.youtubeId}`);
    const evil = { ...EXTERNAL_CLIPS[0], youtubeId: 'x"><script>alert(1)</script>' };
    expect(clipEmbedUrl(evil)).toBeNull();
    expect(clipEmbedUrl(archiveClip(ARCHIVE_VIDEO as never))).toBeNull();
  });

  it("archive records become Official-tier clips sourced to their agency", () => {
    const c = archiveClip(ARCHIVE_VIDEO as never);
    expect(c).toMatchObject({ id: "AARO-956955", tier: "official", source: "AARO", kind: "archive", date: "2021" });
  });

  it("filters parse from URL state and filter/sort purely", () => {
    const f = parseClipFilters(new URLSearchParams("tier=news&source=PBS+NewsHour&year=2023&sort=old"));
    expect(f).toEqual({ tier: "news", source: "PBS NewsHour", year: "2023", sort: "old" });
    expect(parseClipFilters(new URLSearchParams("tier=bogus&year=99"))).toEqual({
      tier: "all", source: "all", year: "all", sort: "new",
    });
    const news2023 = filterClips(EXTERNAL_CLIPS, f);
    expect(news2023.map((c) => c.id)).toEqual(["pbs-ufo-congressional-hearing-2023"]);
    const oldest = filterClips(EXTERNAL_CLIPS, parseClipFilters(new URLSearchParams("sort=old")));
    expect(oldest[0].date.startsWith("2004")).toBe(true);
    const community = filterClips(EXTERNAL_CLIPS, parseClipFilters(new URLSearchParams("tier=community")));
    expect(community.every((c) => c.tier === "community")).toBe(true);
    expect(community.length).toBeGreaterThan(0);
  });

  it("nav: /clips lights the Clips tab, deep links go back to /clips", () => {
    expect(activeTabForPath("/clips")).toBe("clips");
    expect(activeTabForPath("/clips/house-oversight-uap-hearing-2023")).toBe("clips");
    expect(parentPath("/clips/house-oversight-uap-hearing-2023")).toBe("/clips");
  });
});

describe("/clips screen", () => {
  it("mixes archive + external clips, every card tier-labelled, no iframe before tap", async () => {
    renderAppAt("/clips");
    await screen.findByRole("heading", { level: 1, name: /clips/i });
    const archiveCard = await screen.findByText("Navy 2021 Flyby video");
    expect(archiveCard).toBeInTheDocument();
    expect(screen.getByText(/Media Briefing Unidentified Anomalous Phenomena/)).toBeInTheDocument();
    // Community clip is labelled unverified on its card, not just in prose.
    const community = document.querySelector("[data-clip='senate-aaro-hearing-2023-blackvault']")!;
    expect(within(community as HTMLElement).getByText(/community · unverified/i)).toBeInTheDocument();
    // Nothing from YouTube loads until play is tapped.
    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /play: media briefing/i }));
    const frame = document.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/eoY2sGo7ZiY/);
    expect(frame.getAttribute("sandbox")).toContain("allow-scripts");
    expect(frame.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
  });

  it("tier filter is URL state: ?tier=community shows only community clips", async () => {
    renderAppAt("/clips?tier=community");
    await screen.findByText(/Unidentified Anomalous Phenomena \(UAP\) Public Hearing - In Full/);
    expect(screen.queryByText("Navy 2021 Flyby video")).toBeNull();
    expect(screen.queryByText(/Media Briefing Unidentified/)).toBeNull();
  });

  it("deep link /clips/:id features that clip with a share button", async () => {
    renderAppAt("/clips/nasa-uap-report-briefing-2023");
    const featured = await screen.findByText(/copy clip link/i);
    expect(featured).toBeInTheDocument();
    const section = document.querySelector("[data-featured-clip='nasa-uap-report-briefing-2023']")!;
    expect(within(section as HTMLElement).getByText("Official")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText(/NASA Science/)).toBeInTheDocument();
  });

  it("unknown clip id says so and still lists clips", async () => {
    renderAppAt("/clips/no-such-clip");
    expect(await screen.findByText(/no clip called/i)).toBeInTheDocument();
    expect(await screen.findByText("Navy 2021 Flyby video")).toBeInTheDocument();
  });
});
