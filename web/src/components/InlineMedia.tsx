// Inline rendering of media mentioned in a forum post (Hector 2026-12-23):
// picture / PDF / video / audio / YouTube shows up right there in the post.
// Classification + safety allowlist live in lib/inlineMedia.ts; this is
// presentation only, matching RecordEmbed's box language. PDF: inline
// iframe preview on desktop, tap-to-open card on mobile (mobile browsers
// render PDF iframes blank — same rule as lib/recordMedia).
import { useState } from "react";
import type { InlineMedia as InlineMediaData } from "../lib/inlineMedia";
import { useMediaQuery } from "../lib/useMediaQuery";
import { useOverlay } from "../overlays/OverlayProvider";

const BOX = "my-2 block w-full max-w-[520px] overflow-hidden rounded-[10px] border border-line2 bg-black";

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function InlineMedia({ media }: { media: InlineMediaData }) {
  const { openViewer } = useOverlay();
  const isDesktop = useMediaQuery("(min-width: 900px)");
  const [pdfOpen, setPdfOpen] = useState(false);
  const host = hostLabel(media.url);

  return (
    <span data-inline-media={media.kind} className="block">
      {media.kind === "image" && (
        <button
          type="button"
          onClick={() => openViewer({ kind: "image", url: media.url, label: host })}
          aria-label={`open image from ${host}`}
          className={BOX}
        >
          <img src={media.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-[380px] w-full object-contain" />
        </button>
      )}
      {media.kind === "video" && (
        <video src={media.url} controls playsInline preload="metadata" className={`${BOX} max-h-[380px]`} />
      )}
      {media.kind === "audio" && <audio src={media.url} controls preload="metadata" className="my-2 block w-full max-w-[520px]" />}
      {media.kind === "youtube" && (
        <span className={`${BOX} aspect-video`}>
          <iframe
            src={media.embedUrl}
            title="YouTube video"
            loading="lazy"
            allow="accelerometer; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="h-full w-full border-0"
          />
        </span>
      )}
      {media.kind === "pdf" &&
        (isDesktop && pdfOpen ? (
          <span className={`${BOX} h-[480px]`}>
            <iframe src={media.url} title={`PDF from ${host}`} loading="lazy" sandbox="" className="h-full w-full border-0 bg-white" />
          </span>
        ) : (
          <button
            type="button"
            onClick={() => (isDesktop ? setPdfOpen(true) : window.open(media.url, "_blank", "noopener,noreferrer"))}
            aria-label={`open PDF from ${host}`}
            className={`${BOX} relative text-left`}
          >
            <span className="block px-3 py-4 font-mono text-[11px] text-dim">
              PDF · {host}
              <span className="mt-1 block truncate text-[10px] text-faint">{media.url}</span>
            </span>
            <span className="absolute bottom-2 right-2 rounded-[7px] px-2 py-1 font-mono text-[10px] text-white" style={{ background: "rgba(0,0,0,.6)" }}>
              ⛶ {isDesktop ? "preview PDF" : "open PDF"}
            </span>
          </button>
        ))}
    </span>
  );
}
