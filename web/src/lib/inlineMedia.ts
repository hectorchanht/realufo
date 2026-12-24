// Inline media classification for forum post bodies (Hector 2026-12-23:
// "pictures/pdf/any media shows up after mentioning it so people will just
// see it right there"). A mentioned media URL renders inline in the post —
// no click-out-to-see. Archive record mentions already embed via
// RecordEmbed; this covers external media URLs.
//
// Safety: https only, extension/host allowlist, YouTube via the nocookie
// embed host with a validated video id. Anything else stays a plain link.
// Never returns a URL the caller didn't pass (except the constructed
// youtube-nocookie embed from a validated id), so no injection surface.
export type InlineMedia =
  | { kind: "image"; url: string }
  | { kind: "pdf"; url: string }
  | { kind: "video"; url: string }
  | { kind: "audio"; url: string }
  | { kind: "youtube"; url: string; embedUrl: string; videoId: string };

const IMAGE_EXT = /\.(?:jpe?g|png|gif|webp|avif)$/i; // no svg: scriptable
const VIDEO_EXT = /\.(?:mp4|webm|mov|m4v)$/i;
const AUDIO_EXT = /\.(?:mp3|wav|ogg|m4a|flac)$/i;
const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;

export function classifyInlineMedia(raw: string): InlineMedia | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.username || u.password) return null;

  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    const id =
      host === "youtu.be"
        ? u.pathname.split("/").filter(Boolean)[0]
        : u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/") || u.pathname.startsWith("/live/")
          ? u.pathname.split("/").filter(Boolean)[1]
          : u.searchParams.get("v");
    if (id && YT_ID.test(id)) {
      return { kind: "youtube", url: raw, videoId: id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    return null;
  }

  const path = u.pathname;
  if (IMAGE_EXT.test(path)) return { kind: "image", url: raw };
  if (/\.pdf$/i.test(path)) return { kind: "pdf", url: raw };
  if (VIDEO_EXT.test(path)) return { kind: "video", url: raw };
  if (AUDIO_EXT.test(path)) return { kind: "audio", url: raw };
  return null;
}

/** Max inline embeds per post — flood/spam guard, rest stay plain links. */
export const MAX_INLINE_MEDIA_PER_POST = 6;

// ---- Board sorting (Reddit hot/new/top, UFO boards) ----
export type BoardSort = "hot" | "new" | "top";
export const BOARD_SORTS: BoardSort[] = ["hot", "new", "top"];

export function parseBoardSort(v: string | null): BoardSort {
  return v === "new" || v === "top" ? v : "hot";
}

interface SortableThread {
  no: number;
  votes: number;
  reply_count: number;
  hot: number;
}

/** Pure, stable: hot = flagged first then engagement; new = highest No.
 *  first (Nos are monotonic); top = votes then replies. */
export function sortThreads<T extends SortableThread>(threads: T[], sort: BoardSort): T[] {
  const out = [...threads];
  if (sort === "new") out.sort((a, b) => b.no - a.no);
  else if (sort === "top") out.sort((a, b) => b.votes - a.votes || b.reply_count - a.reply_count || b.no - a.no);
  else
    out.sort(
      (a, b) =>
        b.hot - a.hot || b.votes + b.reply_count * 2 - (a.votes + a.reply_count * 2) || b.no - a.no,
    );
  return out;
}
