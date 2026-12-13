import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { SpaceNews } from "../components/SpaceNews";

const useSpaceNewsMock = vi.fn();
vi.mock("../api/queries", () => ({ useSpaceNews: () => useSpaceNewsMock() }));

const item = (id: number, title: string) => ({
  id: `snapi:${id}`, title, url: `https://news.example/${id}`, site: "SpaceNews", summary: "", image: null, publishedAt: "2026-12-12T10:00:00.000Z",
});

describe("SpaceNews strip", () => {
  beforeEach(() => useSpaceNewsMock.mockReset());

  it("renders headlines as external links with site, date and the API credit", () => {
    useSpaceNewsMock.mockReturnValue({ isLoading: false, data: { source: "spaceflightnews", status: "fresh", fetchedAt: "x", items: [item(1, "Pentagon releases new UAP files"), item(2, "Starship flies again")] } });
    render(<SpaceNews />);
    expect(screen.getByRole("heading", { name: /in the news/i })).toBeInTheDocument();
    const a = screen.getByRole("link", { name: /Pentagon releases new UAP files/ });
    expect(a.getAttribute("href")).toBe("https://news.example/1");
    expect(a.getAttribute("rel")).toContain("noopener");
    expect(screen.getAllByText(/SpaceNews ·/)).toHaveLength(2);
    expect(screen.getAllByText("Dec 12, 2026")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /via Spaceflight News API/ }).getAttribute("href")).toBe("https://www.spaceflightnewsapi.net/");
  });

  it("a stale last-good copy still renders", () => {
    useSpaceNewsMock.mockReturnValue({ isLoading: false, data: { source: "spaceflightnews", status: "stale", reason: "timeout", fetchedAt: "x", items: [item(3, "Old but good")] } });
    const { container } = render(<SpaceNews />);
    expect(screen.getByText("Old but good")).toBeInTheDocument();
    expect(container.querySelector("[data-status=stale]")).not.toBeNull();
  });

  it("skeleton while loading, never a text placeholder", () => {
    useSpaceNewsMock.mockReturnValue({ isLoading: true, data: undefined });
    render(<SpaceNews />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(screen.queryByText(/loading/i)).toBeNull();
  });

  it("fallback (no items) or request error renders nothing — no blank block", () => {
    useSpaceNewsMock.mockReturnValue({ isLoading: false, data: { source: "spaceflightnews", status: "fallback", reason: "http", fetchedAt: null, items: [] } });
    expect(render(<SpaceNews />).container.innerHTML).toBe("");
    useSpaceNewsMock.mockReturnValue({ isLoading: false, isError: true, data: undefined });
    expect(render(<SpaceNews />).container.innerHTML).toBe("");
  });
});
