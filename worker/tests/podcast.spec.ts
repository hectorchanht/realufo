// worker/tests/podcast.spec.ts — RSS parse, the directory feed, and the R2 audio mirror.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import worker from "../index";
import { parsePodcastFeed, PODCAST_FEED_URL } from "../routes/podcast";

const ROSWELL = "ep-01658671-5677-4bd6-8d8c-5ba9477fe5ea"; // mapped to /case/roswell in podcast.ts
const item = (guid: string, title: string, audio: string, extra = "") =>
  `<item><title>${title}</title><description><![CDATA[Desc of ${guid}]]></description><guid isPermaLink="false">${guid}</guid>
   <pubDate>Fri, 04 Dec 2026 09:00:00 GMT</pubDate><itunes:duration>315</itunes:duration>${audio ? `<enclosure url="${audio}" type="audio/mpeg"/>` : ""}${extra}</item>`;
const FEED = `<rss><channel><title>Show</title>
  ${item(ROSWELL, "Roswell &amp; the debris", "https://cdn.test/roswell.mp3?a=1&amp;b=2")}
  ${item("ep-new", "Unmapped <![CDATA[<b>]]>", "https://cdn.test/new.mp3")}
  ${item("ep-draft", "No audio yet", "")}
</channel></rss>`;

const AUDIO = new Uint8Array(120_000).map((_, i) => i % 251);
let audioBody: Uint8Array = AUDIO;
let feedStatus = 200;
let fetched: string[] = [];
const call = (p: string, headers: Record<string, string> = {}) =>
  worker.fetch(new Request("https://realufo.org" + p, { headers }), env as any, {} as any);

beforeEach(async () => {
  audioBody = AUDIO; feedStatus = 200; fetched = [];
  await env.MEDIA.delete("podcast/roswell.mp3");
  await caches.default.delete("https://realufo.org/__podcast_episodes");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
    const url = String(u);
    fetched.push(url);
    if (url === PODCAST_FEED_URL) return new Response(FEED, { status: feedStatus });
    if (url.startsWith("https://cdn.test/")) return new Response(audioBody);
    throw new Error("unexpected fetch " + url);
  });
});
afterEach(() => vi.restoreAllMocks());

describe("parsePodcastFeed", () => {
  it("reads every field, unescapes, maps the case slug and skips items without audio", () => {
    const eps = parsePodcastFeed(FEED);
    expect(eps.map((e) => e.guid)).toEqual([ROSWELL, "ep-new"]);
    expect(eps[0]).toEqual({
      guid: ROSWELL, title: "Roswell & the debris", description: `Desc of ${ROSWELL}`, pubDate: "2026-12-04",
      audioUrl: "https://cdn.test/roswell.mp3?a=1&b=2", durationSecs: 315, caseSlug: "roswell",
    });
    expect(eps[1].caseSlug).toBe("");
  });

  it("an unreadable date or duration degrades instead of throwing", () => {
    const [e] = parsePodcastFeed(`<item><guid>g</guid><pubDate>soon</pubDate><itunes:duration>05:15</itunes:duration><enclosure url="https://cdn.test/a.mp3"/></item>`);
    expect(e).toMatchObject({ pubDate: "", durationSecs: 0, title: "" });
    expect(parsePodcastFeed("<html>error page</html>")).toEqual([]);
  });
});

describe("podcast routes", () => {
  it("episodes: known cases play same-origin, unmapped ones keep the feed URL", async () => {
    const { episodes }: any = await (await call("/api/podcast/episodes")).json();
    expect(episodes.map((e: any) => e.audioUrl)).toEqual(["/api/podcast/audio/roswell", "https://cdn.test/new.mp3"]);
  });

  it("episodes: a feed outage gives an empty list, and the failure is not cached", async () => {
    feedStatus = 503;
    expect(await (await call("/api/podcast/episodes")).json()).toEqual({ episodes: [] });
    feedStatus = 200;
    expect(((await (await call("/api/podcast/episodes")).json()) as any).episodes).toHaveLength(2);
  });

  it("feed.xml: owner email, absolute audio URLs, escaped text, one item per episode", async () => {
    const res = await call("/podcast/feed.xml");
    expect(res.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await res.text();
    expect(xml).toMatch(/<itunes:email>[^<@]+@[^<]+<\/itunes:email>/); // YouTube rejects a feed without it
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml).toContain("<title>Roswell &amp; the debris</title>");
    expect(xml).toMatch(/<enclosure url="https:\/\/realufo\.org\/api\/podcast\/audio\/roswell" length="\d+" type="audio\/mpeg"\/>/);
    expect(xml).toContain("<link>https://realufo.org/case/roswell</link>");
    expect(xml).toContain("<pubDate>Fri, 04 Dec 2026 12:00:00 GMT</pubDate>");
  });

  it("audio: first request mirrors into R2, the next is served from R2 alone", async () => {
    const first = await call("/api/podcast/audio/roswell");
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("audio/mpeg");
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(AUDIO);
    expect(fetched).toContain("https://cdn.test/roswell.mp3?a=1&b=2");
    fetched = [];
    const second = await call("/api/podcast/audio/roswell");
    expect((await second.arrayBuffer()).byteLength).toBe(AUDIO.length);
    expect(fetched).toEqual([]);
  });

  it("audio: byte ranges get 206 with the exact slice", async () => {
    await env.MEDIA.put("podcast/roswell.mp3", AUDIO);
    const res = await call("/api/podcast/audio/roswell", { range: "bytes=100-199" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes 100-199/${AUDIO.length}`);
    expect(res.headers.get("content-length")).toBe("100");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(AUDIO.slice(100, 200));
  });

  it("audio: a tiny body (an error page) is never stored as the episode", async () => {
    audioBody = new TextEncoder().encode("<html>expired link</html>");
    expect((await call("/api/podcast/audio/roswell")).status).toBe(404);
    expect(await env.MEDIA.head("podcast/roswell.mp3")).toBeNull();
  });

  it("audio: unknown and malformed slugs are 404", async () => {
    expect((await call("/api/podcast/audio/not-a-case")).status).toBe(404);
    fetched = [];
    expect((await call("/api/podcast/audio/..%2Fsecret")).status).toBe(404);
    expect(fetched).toEqual([]);
  });
});
