// United Dawn formal email shell (2026-11-28): shell() wears the house
// template shape with RealUFO identity, and sendEmail() ships BOTH the
// HTML and a readable plain-text part to Resend.
import { describe, it, expect, vi, afterEach } from "vitest";
import { shell, htmlToText, sendEmail } from "../lib/email";

describe("shell — united formal template, RealUFO identity", () => {
  const html = shell("One more click", `<p style="font-size:14px">Body copy here.</p>`);

  it("carries the branded header and RealUFO brand green", () => {
    expect(html).toContain("RealUFO");
    expect(html).toContain("REALUFO.ORG");
    expect(html).toContain("#4df0a6");
  });

  it("opens the card with the formal greeting and the title", () => {
    expect(html).toContain("Hi there,");
    expect(html).toContain("One more click");
    expect(html).toContain("Body copy here.");
  });

  it("ends with the formal two-line footer", () => {
    expect(html).toContain("Declassified UAP archive");
    expect(html).toContain("RealUFO &middot; Dawn Studio &middot; realufo.org");
  });
});

describe("htmlToText", () => {
  it("renders links as label (url), blocks as lines, decodes entities", () => {
    const text = htmlToText(
      `<p>First &amp; foremost</p><p><a href="https://realufo.org/doc/X">Read the file</a></p><ul><li>one</li><li>two</li></ul>`,
    );
    expect(text).toContain("First & foremost");
    expect(text).toContain("Read the file (https://realufo.org/doc/X)");
    expect(text).toContain("- one");
    expect(text).toContain("- two");
    expect(text).not.toContain("<p>");
  });

  it("keeps a bare-url link as just the url", () => {
    expect(htmlToText(`<a href="https://realufo.org">https://realufo.org</a>`)).toBe("https://realufo.org");
  });
});

describe("sendEmail — both parts to Resend", () => {
  afterEach(() => vi.restoreAllMocks());

  it("posts html + derived text, from the own-domain From", async () => {
    const seen: any[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input: any, init: any) => {
      seen.push(JSON.parse(init?.body ?? "{}"));
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    });
    const env = { RESEND_API_KEY: "rk_test" } as any;
    const confirmUrl = "https://realufo.org/api/email/confirm?token=" + "tok123";
    const bodyHtml = '<p>Click <a href="' + confirmUrl + '">CONFIRM</a> to confirm it</p>';
    const ok = await sendEmail(env, "a@example.com", "Confirm your RealUFO alerts", shell("One more click", bodyHtml));
    expect(ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0].from).toContain("alerts@realufo.org");
    expect(seen[0].html).toContain("CONFIRM");
    expect(seen[0].text).toContain("CONFIRM (" + confirmUrl + ")");
    expect(seen[0].text).toContain("RealUFO · Dawn Studio · realufo.org");
    expect(seen[0].text).not.toContain("<div");
  });

  it("returns false and sends nothing without a Resend key", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    const ok = await sendEmail({} as any, "a@example.com", "s", "<p>x</p>");
    expect(ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });
});
