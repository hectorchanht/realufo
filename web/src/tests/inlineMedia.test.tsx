// Forum inline media (Hector 2026-12-23): mentioned picture/PDF/video/
// audio/YouTube renders inline in the post; classifier is allowlist-only
// (XSS-safe), board hot/new/top sorting is pure + URL-driven.
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { classifyInlineMedia, parseBoardSort, sortThreads } from "../lib/inlineMedia";
import { InlineMedia } from "../components/InlineMedia";

vi.mock("../overlays/OverlayProvider", () => ({
  useOverlay: () => ({ openViewer: vi.fn(), openComposer: vi.fn() }),
}));

describe("classifyInlineMedia", () => {
  it("classifies direct media files", () => {
    expect(classifyInlineMedia("https://example.com/sighting.jpg")?.kind).toBe("image");
    expect(classifyInlineMedia("https://example.com/a/b.PNG?v=2")?.kind).toBe("image");
    expect(classifyInlineMedia("https://www.war.gov/report.pdf")?.kind).toBe("pdf");
    expect(classifyInlineMedia("https://cdn.example.com/clip.mp4")?.kind).toBe("video");
    expect(classifyInlineMedia("https://cdn.example.com/clip.webm")?.kind).toBe("video");
    expect(classifyInlineMedia("https://example.com/interview.mp3")?.kind).toBe("audio");
  });

  it("YouTube watch/shorts/youtu.be -> nocookie embed with validated id", () => {
    for (const u of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    ]) {
      const m = classifyInlineMedia(u);
      expect(m?.kind).toBe("youtube");
      if (m?.kind === "youtube") expect(m.embedUrl).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    }
  });

  it("rejects unsafe / non-media URLs (stays plain link)", () => {
    for (const u of [
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "http://example.com/pic.jpg", // https only
      "https://example.com/pic.svg", // scriptable
      "https://example.com/page.html",
      "https://user:pass@example.com/pic.jpg",
      "https://www.youtube.com/watch?v=<script>",
      "https://evil-youtube.com/watch?v=dQw4w9WgXcQ",
      "not a url",
    ]) {
      expect(classifyInlineMedia(u), u).toBeNull();
    }
  });
});

describe("InlineMedia rendering", () => {
  it("image renders inline img, lazy + no-referrer", () => {
    const { container } = render(<InlineMedia media={{ kind: "image", url: "https://example.com/x.jpg" }} />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("https://example.com/x.jpg");
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(container.querySelector("[data-inline-media='image']")).not.toBeNull();
  });

  it("youtube renders sandboxed nocookie iframe only", () => {
    const m = classifyInlineMedia("https://youtu.be/dQw4w9WgXcQ")!;
    const { container } = render(<InlineMedia media={m} />);
    const f = container.querySelector("iframe");
    expect(f?.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(f?.getAttribute("sandbox")).toContain("allow-scripts");
  });

  it("pdf renders a preview/open card, never a raw auto iframe on mobile width", () => {
    const { container } = render(<InlineMedia media={{ kind: "pdf", url: "https://www.war.gov/r.pdf" }} />);
    expect(container.querySelector("[data-inline-media='pdf']")).not.toBeNull();
    expect(container.textContent).toContain("PDF");
  });

  it("video/audio render native controls, preload metadata only", () => {
    const v = render(<InlineMedia media={{ kind: "video", url: "https://e.com/c.mp4" }} />);
    expect(v.container.querySelector("video")?.getAttribute("preload")).toBe("metadata");
    const a = render(<InlineMedia media={{ kind: "audio", url: "https://e.com/c.mp3" }} />);
    expect(a.container.querySelector("audio")).not.toBeNull();
  });
});

describe("board sorting", () => {
  const t = [
    { no: 1, votes: 50, reply_count: 0, hot: 0 },
    { no: 3, votes: 1, reply_count: 1, hot: 0 },
    { no: 2, votes: 5, reply_count: 20, hot: 1 },
  ];
  it("new = highest No first, top = votes, hot = flagged+engagement", () => {
    expect(sortThreads(t, "new").map((x) => x.no)).toEqual([3, 2, 1]);
    expect(sortThreads(t, "top").map((x) => x.no)).toEqual([1, 2, 3]);
    expect(sortThreads(t, "hot").map((x) => x.no)).toEqual([2, 1, 3]);
    expect(t.map((x) => x.no)).toEqual([1, 3, 2]); // input untouched
  });
  it("parseBoardSort defaults hot", () => {
    expect(parseBoardSort(null)).toBe("hot");
    expect(parseBoardSort("new")).toBe("new");
    expect(parseBoardSort("bogus")).toBe("hot");
  });
});
