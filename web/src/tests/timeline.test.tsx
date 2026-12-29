// /timeline and /timeline/:year: totals, year links, the open year's files, bad years.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import TimelineScreen from "../screens/Timeline";

const useTimeline = vi.fn();
const useRecords = vi.fn();
vi.mock("../api/queries", () => ({ useTimeline: () => useTimeline(), useRecords: (...a: unknown[]) => useRecords(...a) }));
vi.mock("../components/DocCard", () => ({ DocCard: ({ record }: { record: { id: string } }) => <div>{record.id}</div> }));

const Where = () => <output>{useLocation().pathname}</output>;
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/timeline" element={<TimelineScreen />} />
        <Route path="/timeline/:year" element={<TimelineScreen />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  useRecords.mockReset().mockReturnValue({ data: { records: [{ id: "REC-1947" }] }, isLoading: false });
  useTimeline.mockReset().mockReturnValue({
    isLoading: false,
    data: { years: [{ year: 1947, count: 3 }, { year: 1964, count: 1 }], dated: 4, undated: 2, peak: { year: 1947, count: 3 }, min: 1947, max: 1964 },
  });
});

describe("Timeline", () => {
  it("shows the totals and links every year of a decade that has files", () => {
    open("/timeline");
    expect(screen.getByText("Peak year · 1947")).toBeInTheDocument();
    expect(screen.getByText("1947–1964")).toBeInTheDocument();
    const forties = screen.getByRole("group", { name: "1940s sightings by year" });
    expect(within(forties).getAllByRole("link")).toHaveLength(10);
    expect(within(forties).getByRole("link", { name: "1947: 3 files" })).toHaveAttribute("href", "/timeline/1947");
    expect(screen.queryByRole("group", { name: /1950s/ })).toBeNull(); // no files, no group
    expect(useRecords).not.toHaveBeenCalled();
  });

  it("/timeline/1947 lists that year's files, links the decade, and its bar closes it", () => {
    open("/timeline/1947");
    const panel = screen.getByRole("region", { name: "1947 sightings" });
    expect(within(panel).getByText("REC-1947")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /See all in the 1940s/ })).toHaveAttribute("href", "/decade/1940s");
    expect(useRecords.mock.calls[0][0]).toMatchObject({ year: "1947" });
    expect(screen.getByRole("link", { name: "1947: 3 files" })).toHaveAttribute("href", "/timeline");
  });

  it("a malformed year goes back to /timeline", () => {
    open("/timeline/19x7");
    expect(screen.getByRole("status")).toHaveTextContent(/^\/timeline$/);
  });

  it("says so when nothing is dated", () => {
    useTimeline.mockReturnValue({ isLoading: false, data: { years: [], dated: 0, undated: 5, peak: null, min: null, max: null } });
    open("/timeline");
    expect(screen.getByText("No dated sightings in the archive yet.")).toBeInTheDocument();
  });

  // Bug, not fixed here: the screen never reads the query's error, so a failed load
  // tells the visitor the archive is empty. Remove .fails together with the fix.
  it.fails("a failed load is not shown as an empty archive", () => {
    useTimeline.mockReturnValue({ isLoading: false, data: undefined, error: new Error("offline"), isError: true });
    open("/timeline");
    expect(screen.queryByText("No dated sightings in the archive yet.")).toBeNull();
  });
});
