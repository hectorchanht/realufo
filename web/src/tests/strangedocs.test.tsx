// StrangeDocs showcase guardrails (Hector 2026-12-24): only verified+
// reviewed records surface; watch-/claim- never appear; cards link to the
// strangedocs.com canonical with provenance label; empty snapshot hides the
// home section (fallback, never a blank shell).
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StrangeDocsSection } from "../components/StrangeDocs";
import Strange from "../screens/Strange";
import { STRANGE_DOCS, STRANGE_LABEL } from "../lib/strangedocs";
// @ts-expect-error plain .mjs build script, no types
import { parseFeed, isVerifiedPage } from "../../../scripts/strangedocs-snapshot.mjs";

describe("snapshot guardrail", () => {
  it("contains no watch-/claim- records and only strangedocs.com canonicals", () => {
    expect(STRANGE_DOCS.length).toBeGreaterThan(0);
    for (const d of STRANGE_DOCS) {
      expect(d.id.startsWith("watch-")).toBe(false);
      expect(d.id.startsWith("claim-")).toBe(false);
      expect(d.link).toMatch(/^https:\/\/strangedocs\.com\/doc\/[a-z0-9-]+\/$/);
    }
  });

  it("isVerifiedPage rejects watch/claim/disputed/unproven, accepts confirmed", () => {
    const confirmed = '<p class="status-note">Evidence status: Confirmed by primary sources — court records.</p>';
    const disputed = '<p class="status-note">Evidence status: Disputed — contradicted by Navy records.</p>';
    const unproven = '<p class="status-note">Evidence status: No primary-source evidence either way.</p>';
    expect(isVerifiedPage(confirmed, "family-jewels")).toBe(true);
    expect(isVerifiedPage(confirmed, "watch-new-release")).toBe(false);
    expect(isVerifiedPage(confirmed, "claim-something")).toBe(false);
    expect(isVerifiedPage(disputed, "philadelphia-experiment")).toBe(false);
    expect(isVerifiedPage(unproven, "some-claim")).toBe(false);
    expect(isVerifiedPage("<html>no note</html>", "family-jewels")).toBe(false);
  });

  it("parseFeed extracts items and drops non-canonical links", () => {
    const xml = `<rss><channel>
      <item><title>A &amp; B</title><link>https://strangedocs.com/doc/a-b/</link><pubDate>2026-01-02T12:00:00Z</pubDate><description>Sum.</description><category>Topic</category></item>
      <item><title>Evil</title><link>https://evil.example/doc/x/</link><pubDate>2026-01-02</pubDate><description>x</description><category>y</category></item>
    </channel></rss>`;
    const items = parseFeed(xml);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "a-b", title: "A & B", date: "2026-01-02" });
  });
});

describe("rendering", () => {
  it("home section shows provenance label and canonical card links", () => {
    render(
      <MemoryRouter>
        <StrangeDocsSection limit={2} />
      </MemoryRouter>,
    );
    expect(screen.getByText(new RegExp(STRANGE_LABEL.slice(0, 24)))).toBeTruthy();
    const links = screen.getAllByRole("link").filter((a) => (a as HTMLAnchorElement).href.includes("strangedocs.com/doc/"));
    expect(links).toHaveLength(2);
    expect(screen.getAllByText("Strange Docs ↗").length).toBe(2);
  });

  it("/strange page lists every snapshot record", () => {
    render(
      <MemoryRouter>
        <Strange />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole("link").filter((a) => (a as HTMLAnchorElement).href.includes("strangedocs.com/doc/"));
    expect(links).toHaveLength(STRANGE_DOCS.length);
  });
});
