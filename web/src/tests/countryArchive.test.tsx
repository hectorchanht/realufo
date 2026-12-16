// CountryArchive screen: editorial renders immediately, the live catalog
// section swaps in from useCountryArchive (mocked at the api/queries
// boundary, same convention as archive.test.tsx).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { CountryArchiveLive } from "../api/types";
import CountryArchive from "../screens/CountryArchive";

const live: CountryArchiveLive = {
  slug: "geipan",
  count: 3404,
  lastChecked: "2026-12-16T08:30:00Z",
  lastChanged: "2026-12-15T08:30:00Z",
  status: "ok",
  records: [{
    id: "2026-01-51731", title: "Latest case", summary: "A luminous object.",
    date: "2026-01-30", classification: "PAN D", region: "Yvelines (78)",
    agency: "GEIPAN", href: "https://www.cnes-geipan.fr/fr/cas/2026-01-51731",
  }],
};

let state: { data?: CountryArchiveLive; isError: boolean } = { isError: false };
vi.mock("../api/queries", () => ({ useCountryArchive: () => state }));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/archive/:country" element={<CountryArchive />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  cleanup();
  state = { isError: false };
});

describe("CountryArchive", () => {
  it("renders editorial immediately with a loading catalog section", () => {
    renderAt("/archive/geipan");
    expect(screen.getByText(/longest continuously operating/)).toBeTruthy();
    expect(screen.getByText("Loading the merged catalog…")).toBeTruthy();
    expect(screen.queryByText(/Catalog sync pending/)).toBeNull();
  });

  it("swaps in the live catalog when the fetch lands", () => {
    state = { data: live, isError: false };
    renderAt("/archive/geipan");
    expect(screen.getByText("3,404 case records in the merged catalog")).toBeTruthy();
    expect(screen.getByText(/Source last checked 2026-12-16 · catalog last changed 2026-12-15/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Latest case" }))
      .toHaveAttribute("href", "https://www.cnes-geipan.fr/fr/cas/2026-01-51731");
  });

  it("shows the honest pending line on fetch error", () => {
    state = { isError: true };
    renderAt("/archive/geipan");
    expect(screen.getByText(/Catalog sync pending/)).toBeTruthy();
  });
});
