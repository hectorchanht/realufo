// Archive screen tests (Task 18). Mocks useBootstrap/useRecords at the
// api/queries module boundary (same convention as tests/feed.test.tsx) so the
// screen renders off a small deterministic fixture instead of hitting the
// (absent, in tests) Worker — this also covers DocCard's internal
// `useBootstrap()` call, since it resolves to the same mocked module.
//
// `useRecords` is mocked as a `vi.fn()` whose implementation branches on the
// incoming params (archive/q), so a chip click / debounced search box can be
// asserted two ways at once: (1) the hook was actually invoked with the
// expected filter value (proving the URL-search-param -> useRecords wiring),
// and (2) the rendered DocCard grid changed to match (proving the screen
// re-renders off that new data) — see FRONTEND-CONTEXT.md's query-hooks
// contract and DocCard.tsx's header note on why it needs useBootstrap mocked
// here too.
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { act, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import type { Bootstrap, RecordFacets, RecordsListResponse } from "../api/types";
import { renderAppAt } from "./util";

const mockBootstrap: Bootstrap = {
  archives: [
    { id: "wargov", label: "War.gov · PURSUE", flag: "🇺🇸", accent: "#9184d9", count: 222, coord: "" },
    { id: "nara", label: "NARA · Blue Book", flag: "🇺🇸", accent: "#c8d0dc", count: 12618, coord: "" },
  ],
  boards: [],
  stats: {
    records: 91808,
    archives: 15,
    countries: 40,
    videos: 120,
    onlineNow: 12,
    threads: 300,
    postsToday: 40,
    yearsCovered: 78,
    byDecade: [],
    topLocations: [],
  },
  ticker: [],
  sightings: [],
  cases: [],
};

const cardWargov = {
  id: "rec1",
  archive: "wargov",
  agency: "CIA",
  title: "CIA-UAP-017, Placement on High Alert",
  summary: "summary text",
  kind: "pdf" as const,
  redacted: 0,
  thumb: null,
  location: null,
  incident_date: null,
  doc_date: null,
};

const cardNara = {
  id: "rec2",
  archive: "nara",
  agency: "NARA",
  title: "Blue Book Case File 1952 Michigan",
  summary: "summary text",
  kind: "pdf" as const,
  redacted: 0,
  thumb: null,
  location: null,
  incident_date: null,
  doc_date: null,
};

const allRecords: RecordsListResponse = { count: 2, records: [cardWargov, cardNara] };
const naraOnly: RecordsListResponse = { count: 1, records: [cardNara] };
const empty: RecordsListResponse = { count: 0, records: [] };

const mockFacets: RecordFacets = {
  releases: [
    { no: 1, date: "2026-05-08", count: 158 },
    { no: 2, date: "2026-05-22", count: 64 },
  ],
  kinds: [{ name: "pdf", count: 391 }, { name: "video", count: 165 }],
  agencies: [{ name: "FBI", count: 11 }],
  decades: [{ decade: 1950, count: 40 }],
  locations: [{ name: "Harare, Zimbabwe", count: 1 }],
  flags: { redacted: 282, unredacted: 312, ai: 370, text: 429, moments: 165, featured: 14 },
  shorts: 12,
};

const useRecordsMock = vi.fn();
const useShortsMock = vi.fn((_q: string, _o?: { enabled?: boolean }) => ({ data: [] as unknown[] }));

vi.mock("../api/queries", () => ({
  useBootstrap: () => ({ data: mockBootstrap, isLoading: false }),
  useRecords: (params: Record<string, unknown>) => useRecordsMock(params),
  useShorts: (q: string, o?: { enabled?: boolean }) => useShortsMock(q, o),
  useFacets: () => ({ data: mockFacets }),
  useHubs: () => ({
    data: { hubs: [{ kind: "agency", slug: "department-of-war", label: "Department of War", count: 267, values: ["DoW", "Department of War"] }] },
  }),
}));

const records = (params: { archive?: string }) =>
  params.archive === "nara" ? { data: naraOnly, isLoading: false } : { data: allRecords, isLoading: false };

// Facet pickers are Astryx Selectors (fleet wave step 2): open the combobox
// named by the facet label, then click the option by its visible label.
function pickFacet(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
}

beforeEach(() => {
  useRecordsMock.mockReset();
  useRecordsMock.mockImplementation(records);
});

// The first app render in a worker is cold (JIT, first jsdom/React paths):
// ~8x a warm one, which on a loaded machine blows the 1s findBy window of
// whichever test runs first. Pay it once here, with room to spare.
beforeAll(async () => {
  useRecordsMock.mockImplementation(records);
  renderAppAt("/archive");
  await screen.findByRole("navigation", { name: "Site" }, { timeout: 8000 });
  cleanup();
});

describe("Archive", () => {
  it("a single mapped tag filter's hub page is linked from the footer", async () => {
    renderAppAt("/archive?agency=DoW");
    const footer = await screen.findByRole("navigation", { name: "Site" });
    expect(await within(footer).findByRole("link", { name: "Department of War page" })).toHaveAttribute("href", "/agency/department-of-war");
    expect(within(footer).getByRole("heading", { name: "This filter" })).toBeInTheDocument();
  });

  it("no hub link for an unmapped filter value", async () => {
    renderAppAt("/archive?agency=IC");
    await screen.findByText(/CIA-UAP-017/);
    expect(screen.queryByRole("link", { name: /page$/ })).toBeNull();
  });

  it("browse and the country archives live in the footer, not the page", async () => {
    renderAppAt("/archive");
    const footer = await screen.findByRole("navigation", { name: "Site" });
    expect(within(footer).getByRole("link", { name: "Browse" })).toHaveAttribute("href", "/browse");
    expect(within(footer).getByRole("link", { name: /GEIPAN/i })).toHaveAttribute("href", "/archive/geipan");
    expect(within(footer).queryByRole("link", { name: /original archive/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /browse by release · agency · location · decade/i })).toBeNull();
  });
  it("renders records as DocCards", async () => {
    renderAppAt("/archive");
    expect(await screen.findByText(/CIA-UAP-017/)).toBeInTheDocument();
    expect(screen.getByText(/Blue Book Case File 1952/)).toBeInTheDocument();
  });

  it("shows the result count from the useRecords response", async () => {
    renderAppAt("/archive");
    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(screen.getByText(/records · swipe a file to flip through/)).toBeInTheDocument();
  });

  it("debounces search input into the q filter passed to useRecords", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);

    const input = screen.getByPlaceholderText(/search 91,808 records/i);
    fireEvent.change(input, { target: { value: "roswell" } });

    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ q: "roswell" })),
    );
  });

  it("clicking an archive chip sets the archive filter and re-renders the grid", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);

    // getByRole (not getByText) — "NARA" also appears as the agency badge
    // (a plain <span>) on the "Blue Book" DocCard once it renders, which
    // would make an unscoped text query ambiguous; scoping to role="button"
    // uniquely picks the archive chip.
    const chip = screen.getByRole("button", { name: /^NARA/ });
    fireEvent.click(chip);

    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ archive: "nara" })),
    );
    expect(await screen.findByText(/Blue Book Case File 1952/)).toBeInTheDocument();
    expect(screen.queryByText(/CIA-UAP-017/)).not.toBeInTheDocument();
  });

  it("solid-fills a selected archive chip with the archive's own accent color; leaves others unfilled", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);

    const naraChip = screen.getByRole("button", { name: /^NARA/ });
    const wargovChip = screen.getByRole("button", { name: /^War\.gov/ });

    // Unselected: neither chip carries an accent fill yet.
    expect(naraChip.getAttribute("style")).not.toContain("#c8d0dc");
    expect(wargovChip.getAttribute("style")).not.toContain("#9184d9");

    fireEvent.click(naraChip);
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ archive: "nara" })),
    );

    // Selected: solid-filled with the archive's own accent (not a tinted/
    // translucent version of it) — RealUFO.dc.html:592's `bg:archMap[c.id].accent`.
    expect(screen.getByRole("button", { name: /^NARA/ })).toHaveStyle({ background: "#c8d0dc" });
    // The other, still-unselected chip stays unfilled.
    expect(screen.getByRole("button", { name: /^War\.gov/ }).getAttribute("style")).not.toContain("#9184d9");
  });

  it("pages through results: next/number buttons set offset, filter change resets to page 1", async () => {
    useRecordsMock.mockImplementation(() => ({ data: { count: 1000, records: [cardWargov] }, isLoading: false }));
    renderAppAt("/archive?page=5");
    await screen.findByText(/CIA-UAP-017/);
    expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 40, offset: 160 }));

    const nav = screen.getByRole("navigation", { name: "Pagination" });
    // 1000 / 40 = 25 pages: 1 … 4 5 6 … 25
    expect(nav.textContent).toBe("1…456…25");
    expect(screen.getByRole("button", { name: "5" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 200 })));

    fireEvent.click(screen.getByRole("button", { name: "25" }));
    await waitFor(() => expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 960 })));
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /^Docs/ }));
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ type: "pdf", offset: 0 })),
    );
  });

  it("jump-to-page input navigates to the typed page, clamped to the last page", async () => {
    useRecordsMock.mockImplementation(() => ({ data: { count: 1000, records: [cardWargov] }, isLoading: false }));
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);

    fireEvent.change(screen.getByLabelText("jump to"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Go to page" }));
    await waitFor(() => expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 440 })));
    expect(screen.getByLabelText("jump to")).toHaveValue(12);

    fireEvent.change(screen.getByLabelText("jump to"), { target: { value: "999" } });
    fireEvent.submit(screen.getByLabelText("jump to").closest("form")!);
    await waitFor(() => expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 960 })));
  });

  it("doc card links forward the archive's filters and page to /doc", async () => {
    useRecordsMock.mockImplementation(() => ({ data: { count: 1000, records: [cardWargov] }, isLoading: false }));
    renderAppAt("/archive?archive=wargov&page=3");
    const card = (await screen.findByText(/CIA-UAP-017/)).closest("a");
    expect(card).toHaveAttribute("href", "/doc/rec1?archive=wargov&page=3");
  });

  it("release chips and agency/decade/location selects write URL filters passed to useRecords", async () => {
    renderAppAt("/archive?page=2");
    await screen.findByText(/CIA-UAP-017/);

    fireEvent.click(screen.getByRole("button", { name: /^R02/ }));
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ release: "2", offset: 0 })),
    );
    expect(screen.getByRole("button", { name: /^R02/ })).toHaveAttribute("aria-pressed", "true");

    pickFacet("Agency", "FBI (11)");
    pickFacet("Decade", "1950s (40)");
    pickFacet("Location", "Harare, Zimbabwe (1)");
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ release: "2", agency: "FBI", decade: "1950", location: "Harare, Zimbabwe" }),
      ),
    );
    const card = (await screen.findByText(/CIA-UAP-017/)).closest("a");
    expect(card?.getAttribute("href")).toContain("release=2");

    fireEvent.click(screen.getByRole("button", { name: /clear all/ }));
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ release: undefined, agency: undefined, decade: undefined, location: undefined }),
      ),
    );
  });

  it("redaction chips are exclusive; has-chips combine; pills remove one filter; sort survives clear all", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);
    const last = () => useRecordsMock.mock.lastCall![0];

    fireEvent.click(screen.getByRole("button", { name: "Redacted 282" }));
    await waitFor(() => expect(last().redacted).toBe("1"));
    fireEvent.click(screen.getByRole("button", { name: "Unredacted 312" }));
    await waitFor(() => expect(last().redacted).toBe("0"));
    expect(screen.getByRole("button", { name: "Redacted 282" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Unredacted 312" }));
    await waitFor(() => expect(last().redacted).toBeUndefined());

    fireEvent.click(screen.getByRole("button", { name: "AI summary 370" }));
    fireEvent.click(screen.getByRole("button", { name: "Featured 14" }));
    await waitFor(() => expect(last().has).toBe("ai,featured"));
    pickFacet("Agency", "FBI (11)");
    pickFacet("Sort", "Oldest incident");
    await waitFor(() => expect(last()).toEqual(expect.objectContaining({ agency: "FBI", sort: "old" })));

    // one pill per active filter (sort is an order, not a filter)
    const pills = screen.getByRole("list", { name: "Active filters" });
    expect(within(pills).getAllByRole("button").map((b) => b.textContent)).toEqual(["FBI ", "AI summary ", "Featured ", "clear all"]);
    fireEvent.click(within(pills).getByRole("button", { name: "Remove AI summary" }));
    await waitFor(() => expect(last().has).toBe("featured"));

    fireEvent.click(within(pills).getByRole("button", { name: /clear all/ }));
    await waitFor(() => expect(last()).toEqual(expect.objectContaining({ agency: undefined, has: undefined, sort: "old" })));
    expect(screen.queryByRole("list", { name: "Active filters" })).not.toBeInTheDocument();
  });

  it("offers a Most discussed sort that flows to the records query", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);
    const last = () => useRecordsMock.mock.lastCall![0];
    fireEvent.click(screen.getByRole("combobox", { name: "Sort" }));
    fireEvent.click(screen.getByRole("option", { name: "Most discussed" }));
    await waitFor(() => expect(last()).toEqual(expect.objectContaining({ sort: "discussed" })));
  });

  it("picking a non-war.gov archive drops the release filter and hides release chips", async () => {
    renderAppAt("/archive?release=1");
    await screen.findByText(/CIA-UAP-017/);
    fireEvent.click(screen.getByRole("button", { name: /^NARA/ }));
    await waitFor(() =>
      expect(useRecordsMock).toHaveBeenLastCalledWith(expect.objectContaining({ archive: "nara", release: undefined })),
    );
    expect(screen.queryByRole("button", { name: /^R01/ })).not.toBeInTheDocument();
  });

  it("hides the pager when everything fits on one page", async () => {
    renderAppAt("/archive");
    await screen.findByText(/CIA-UAP-017/);
    expect(screen.queryByRole("navigation", { name: "Pagination" })).not.toBeInTheDocument();
  });

  it('shows "no records match" when the result count is 0', async () => {
    useRecordsMock.mockReturnValue({ data: empty, isLoading: false });
    renderAppAt("/archive");
    expect(await screen.findByText(/no records match/i)).toBeInTheDocument();
  });
});

describe("Archive Shorts strip", () => {
  it("shows matching Shorts above results when searching, linking to the player with q", async () => {
    useRecordsMock.mockImplementation(records);
    useShortsMock.mockImplementation(((q: string) => ({
      data: q ? [{ id: "DOW-UAP-PR104", title: "Two stars", thumb: null, clip: "https://c/x.mp4", showcase: true }] : [],
    })) as any);
    renderAppAt("/archive?q=star");
    expect(await screen.findByRole("heading", { name: /shorts \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /two stars/i })).toHaveAttribute("href", "/shorts/DOW-UAP-PR104?q=star");
  });

  it("counts every matching Short, not just the loaded page", async () => {
    useRecordsMock.mockImplementation(records);
    useShortsMock.mockImplementation((() => ({
      data: [{ id: "DOW-UAP-PR104", title: "Two stars", thumb: null, clip: "https://c/x.mp4" }],
      total: 75,
      hasNextPage: true,
    })) as any);
    renderAppAt("/archive?q=star");
    expect(await screen.findByRole("heading", { name: /shorts \(75\)/i })).toBeInTheDocument();
  });

  it("Shorts tab: only search + a captioned grid; filters hidden; the next page loads near the bottom", async () => {
    useRecordsMock.mockImplementation(records);
    const fetchNextPage = vi.fn();
    useShortsMock.mockImplementation((() => ({
      data: [{ id: "DOW-UAP-PR104", title: "Two stars", thumb: null, clip: "https://c/x.mp4", showcase: true }],
      total: 75,
      hasNextPage: true,
      fetchNextPage,
    })) as any);
    let seen: IntersectionObserverCallback = () => {};
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: IntersectionObserverCallback) { seen = cb; }
      observe() {}
      disconnect() {}
    });
    renderAppAt("/archive?type=shorts&archive=nara&redacted=1&q=star");
    const card = await screen.findByRole("link", { name: /two stars/i });
    expect(card).toHaveAttribute("href", "/shorts/DOW-UAP-PR104?q=star");
    expect(card).toHaveTextContent("DOW-UAP-PR104");
    expect(screen.getByPlaceholderText(/search 12 shorts/i)).toHaveValue("star");
    expect(screen.getByText("75")).toBeInTheDocument();
    expect(useShortsMock).toHaveBeenCalledWith("star", { enabled: true });
    // Only q applies to Shorts: every filter row and pill is gone.
    for (const name of [/^redacted/i, /^docs/i, /^shorts 12/i, /remove/i]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByRole("combobox", { name: /agency/i })).toBeNull();
    expect(screen.queryByText(/no records match/i)).not.toBeInTheDocument();
    await waitFor(() => expect(document.title).toMatch(/SHORTS/i));
    act(() => seen([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(fetchNextPage).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("no strip without a search", async () => {
    useRecordsMock.mockImplementation(records);
    renderAppAt("/archive");
    await screen.findAllByText(/records/i);
    expect(screen.queryByRole("heading", { name: /shorts/i })).not.toBeInTheDocument();
    expect(useShortsMock).toHaveBeenCalledWith("", { enabled: false });
  });
});

describe("pageList", () => {
  it("never hides a single page behind an ellipsis", async () => {
    const { pageList } = await import("../screens/Archive");
    expect(pageList(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageList(4, 4)).toEqual([1, 2, 3, 4]);
    expect(pageList(5, 20)).toEqual([1, "…", 4, 5, 6, "…", 20]);
    expect(pageList(1, 20)).toEqual([1, 2, "…", 20]);
  });
});
