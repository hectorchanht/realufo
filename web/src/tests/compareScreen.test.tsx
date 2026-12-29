import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import Compare from "../screens/Compare";

const rec = (id: string, title: string, agency: string) => ({ record: { id, title, agency, archive: "wargov", kind: "pdf" } });
const RECORDS: Record<string, unknown> = {
  A1: { ...rec("A1", "Memo one", "CIA"), series: { next: "A2", nextTitle: "Memo two" } },
  A2: rec("A2", "Memo two", "FBI"),
};
vi.mock("../api/queries", () => ({
  useRecord: (id: string) => ({ data: RECORDS[id] }),
  useRecords: () => ({ data: undefined }),
}));

const Where = () => <output data-testid="url">{useLocation().search}</output>;
const show = (search: string) => render(<MemoryRouter initialEntries={["/compare" + search]}><Compare /><Where /></MemoryRouter>);
const url = () => screen.getByTestId("url").textContent;

describe("/compare", () => {
  it("highlights only the fields that differ", () => {
    show("?a=A1&b=A2");
    expect(screen.getByText("CIA")).toHaveClass("text-signal");
    expect(screen.getByText("FBI")).toHaveClass("text-signal");
    for (const same of screen.getAllByText("wargov")) expect(same).not.toHaveClass("text-signal");
  });

  it("swap exchanges A and B, also when only one side is picked", () => {
    const { unmount } = show("?a=A1&b=A2");
    fireEvent.click(screen.getByLabelText("Swap A and B"));
    expect(url()).toBe("?a=A2&b=A1");
    unmount();
    show("?a=A1");
    fireEvent.click(screen.getByLabelText("Swap A and B"));
    expect(url()).toBe("?b=A1");
  });

  it("the same-series button fills B; clear removes a side", () => {
    show("?a=A1");
    fireEvent.click(screen.getByText("Memo two"));
    expect(url()).toBe("?a=A1&b=A2");
    fireEvent.click(screen.getByLabelText("Clear A"));
    expect(url()).toBe("?b=A2");
  });
});
