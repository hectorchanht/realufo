// Cite button on doc pages: one-click copy of a citation in APA / Chicago /
// BibTeX / RIS, so researchers and journalists link back to the archive
// (SEO + attribution). Icon-only (Quote), opens a small modal with format
// tabs + copy button.
//
// The modal is portaled to <body>, so a tap or swipe in it never reaches the
// doc screen's own touch handlers.
import { Button, IconButton } from "@astryxdesign/core";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Quote, X, Copy, Check } from "lucide-react";
import AstryxScope from "./AstryxScope";
import { Modal } from "./Modal";
import { ViewTabs } from "./ViewTabs";
import { useOverlay } from "../overlays/OverlayProvider";
import { buildCitations, type CiteRecord } from "../lib/cite";

const FORMATS = ["APA", "Chicago", "BibTeX", "RIS"] as const;

export default function CiteButton({ record }: { record: CiteRecord | undefined }) {
  const { toast } = useOverlay();
  const [open, setOpen] = useState(false);
  const [fmt, setFmt] = useState<(typeof FORMATS)[number]>("APA");
  const [copied, setCopied] = useState(false);
  const panelId = useId();

  if (!record) return null;
  const cites = buildCitations(record, window.location.origin);

  async function copy() {
    const text = cites[fmt];
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard API unavailable (insecure context): show it so it can be selected manually
      toast("Copy failed — select the text manually");
      return;
    }
    setCopied(true);
    toast(`${fmt} citation copied`);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <>
      <AstryxScope className="flex-none">
        <IconButton label="Cite this record" tooltip="Cite this record" variant="ghost" onClick={() => setOpen(true)} icon={<Quote size={20} />} />
      </AstryxScope>
      {open &&
        createPortal(
          <Modal label="Cite this record" onClose={() => setOpen(false)}>
          <div className="grid h-full place-items-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-[520px] min-w-0 rounded-2xl border border-line bg-bg p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[.5px] text-ink">
                Cite this record
              </h2>
              <AstryxScope className="flex-none">
                <IconButton label="Close" variant="ghost" size="sm" onClick={() => setOpen(false)} icon={<X size={18} />} />
              </AstryxScope>
            </div>
            {/* flex-wrap: on ~320px phones the four tabs (~277px min-content)
                would otherwise force the card wider than the viewport */}
            <ViewTabs
              label="Citation format"
              value={fmt}
              options={FORMATS.map((f) => [f, f] as const)}
              onChange={setFmt}
              panelId={panelId}
              look="btn btn-format"
              className="mb-3"
            />
            <pre id={panelId} role="tabpanel" aria-label={fmt} tabIndex={0} className="mb-3 max-h-[40vh] overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-surface p-3 font-mono text-[12px] leading-[1.6] text-ink">
              {cites[fmt]}
            </pre>
            <AstryxScope>
              <Button
                label={copied ? "Copied" : `Copy ${fmt}`}
                variant="primary"
                onClick={/* design-lint: skip T28 — local: clipboard write, instant, icon flips to Copied */ copy}
                width="100%"
                icon={copied ? <Check size={16} /> : <Copy size={16} />}
              />
            </AstryxScope>
            <p className="mt-2 text-center font-mono text-[11px] text-faint">
              Mirrored official values stay verbatim — cite, don't rewrite.
            </p>
          </div>
          </div>
          </Modal>,
        document.body
      )}
    </>
  );
}
