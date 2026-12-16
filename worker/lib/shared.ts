// Small bits both the Worker's crawler HTML and the SPA render, kept in one place.

// Case stories live on the case page itself since the 2026-12-16 merge
// (release.realufo.org/stories/<slug>/ 301s to /case/<slug>).
export const caseStoryUrl = (slug: string) => `/case/${encodeURIComponent(slug)}`;

export const MAP_INTRO =
  "Each dot is a place a declassified file names, sized by how many files mention it. Open a place to see its files, or browse the places below.";

export const RELEASES_TITLE = "Pentagon UFO File Releases: Dates, Schedule & Next Release";
export const RELEASES_DESCRIPTION =
  "Every Pentagon UFO file release so far: dates, file counts, gaps between drops and when the next release is likely.";
