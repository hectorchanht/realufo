// /leaderboard: ranking order, the week/month tabs, and the empty and failed states.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Leaderboard from "../screens/Leaderboard";

const useRecords = vi.fn();
vi.mock("../api/queries", () => ({ useRecords: (...a: unknown[]) => useRecords(...a) }));
vi.mock("../components/DocCard", () => ({ DocCard: ({ record }: { record: { id: string } }) => <div data-testid="doc">{record.id}</div> }));
const result = (over: object) => ({ data: undefined, error: null, isLoading: false, isPlaceholderData: false, refetch: vi.fn(), ...over });

const open = () => render(<MemoryRouter><Leaderboard /></MemoryRouter>);

beforeEach(() => {
  useRecords.mockReset().mockReturnValue(result({ data: { records: [{ id: "TOP", wtfCount: 9 }, { id: "NEXT" }] } }));
});

describe("Leaderboard", () => {
  it("ranks files in the order the API gives, with their vote counts", () => {
    open();
    expect(screen.getAllByTestId("doc").map((d) => d.textContent)).toEqual(["TOP", "NEXT"]);
    expect(screen.getByLabelText("rank 1").parentElement).toHaveTextContent(/TOP.*9 /);
    expect(screen.getByLabelText("rank 2").parentElement).toHaveTextContent(/NEXT.*0 /);
  });

  it("opens on the month and asks for the week when that tab is picked", () => {
    open();
    expect(useRecords.mock.lastCall![0]).toMatchObject({ sort: "wtf_month" });
    const week = screen.getAllByRole("tab")[0];
    fireEvent.click(week);
    expect(useRecords.mock.lastCall![0]).toMatchObject({ sort: "wtf_week" });
    expect(week).toHaveAttribute("aria-selected", "true");
  });

  it("a failed load offers a retry, not the empty message", () => {
    const refetch = vi.fn();
    useRecords.mockReturnValue(result({ error: new Error("offline"), refetch }));
    open();
    expect(screen.queryByText(/no votes yet/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /retry|again/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("an empty window invites the first vote", () => {
    useRecords.mockReturnValue(result({ data: { records: [] } }));
    open();
    expect(screen.getByText(/no votes yet/i)).toBeInTheDocument();
  });
});
