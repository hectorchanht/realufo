// The fifth "More" tab: every place that isn't one of the four tabs (Ask, Map,
// Cold cases, Browse, Releases). Phone (`sheet`) = a bottom sheet, portaled to
// <body> because BottomTab's slide-away transform would trap a fixed child;
// desktop = a dropdown under the button (lib/useAnchored). Closes on Escape, a tap outside, or
// picking a place. Also holds the site-wide text size (TextSizer row) inside
// the menu — no floating badge on the nav bar. Lit (like a tab) while on one
// of its pages.
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { Download, Share, Smartphone, Upload } from "lucide-react";
import { promptInstall, useInstallMode } from "../lib/install";
import { MORE_ICON as MoreIcon, tabHref, type NavItem, type NavTab } from "./navItems";
import { downloadIdentity, importIdentity } from "../lib/identity";
import { TextSizer } from "./TextSizer";
import { useAnchored } from "../lib/useAnchored";
import { useDismiss } from "../lib/useDismiss";

const itemCls = (sheet: boolean) =>
  `flex w-full items-center gap-3 rounded-lg px-3 font-mono font-medium hover:bg-surface ${sheet ? "min-h-[48px] text-[14px]" : "min-h-[40px] text-[13px]"}`;

export function MoreMenu({ items, activeTab, sheet = false }: { items: NavItem[]; activeTab: NavTab; sheet?: boolean }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  // Close when the page changes. Done while rendering, not in an effect: an effect
  // also runs at mount, after the button is on screen, and undid a tap made in between.
  const [page, setPage] = useState(pathname);
  if (page !== pathname) {
    setPage(pathname);
    setOpen(false);
  }
  const { refs, style } = useAnchored("bottom-end");
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const lit = open || items.some((i) => i.tab === activeTab);
  const row = itemCls(sheet);
  const iconSize = sheet ? 20 : 17;

  const saveId = () => {
    if (confirm("This file is your identity — anyone with it can act as you. Keep it private.")) downloadIdentity();
    setOpen(false);
  };
  const loadId = async (f: File | undefined) => {
    if (!f || !confirm("Replace this device's identity? Votes made here will no longer show as yours.")) return;
    if (importIdentity(await f.text())) location.reload();
    else alert("Not a RealUFO ID file.");
  };

  useDismiss(open, () => setOpen(false), refs.domReference, refs.floating);

  const list = (
    <nav
      ref={refs.setFloating}
      id={id}
      aria-label="More"
      data-popup={sheet ? undefined : ""}
      style={sheet ? undefined : style}
      className={
        sheet
          ? "fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-line bg-bg2 px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] animate-[fadeup_.2s_ease_both]"
          : "z-50 max-h-[var(--avail-h)] w-52 overflow-y-auto rounded-xl border border-line bg-bg2 p-2 shadow-[var(--shadow)]"
      }
    >
      {sheet && <div aria-hidden="true" className="mx-auto mb-2 h-1 w-9 rounded-full bg-line2" />}
      <ul>
        {items.map((item) => {
          const on = item.tab === activeTab;
          const Icon = item.icon;
          return (
            <li key={item.tab}>
              <Link
                to={tabHref(item, activeTab)}
                onClick={() => setOpen(false)}
                aria-current={on ? "page" : undefined}
                className={row}
                style={{ color: on ? "var(--signal)" : "var(--ink)" }}
              >
                <Icon size={iconSize} aria-hidden="true" />
                <span className="sr-only">{item.label}</span>
              </Link>
            </li>
          );
        })}
        <InstallItem sheet={sheet} close={() => setOpen(false)} />
      </ul>
      <div className="my-1 border-t border-line" />
      <TextSizer iconSize={iconSize} className={`flex items-center gap-3 px-3 font-mono font-medium ${sheet ? "min-h-[52px] text-[14px]" : "min-h-[44px] text-[13px]"}`} />
      {/* Same person on another device: move the anon id file (lib/identity.ts). */}
      <div className="my-1 border-t border-line" />
      <button type="button" onClick={saveId} className={row} style={{ color: "var(--ink)" }} aria-label="Download ID" title="Download your anonymous ID to use on another device">
        <Download size={iconSize} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => file.current?.click()} className={row} style={{ color: "var(--ink)" }} aria-label="Upload ID" title="Upload an ID file from another device">
        <Upload size={iconSize} aria-hidden="true" />
      </button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void loadId(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </nav>
  );

  return (
    <div className={sheet ? "flex flex-1" : "flex-none"}>
      <button
        ref={refs.setReference}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={sheet ? undefined : "More"}
        onClick={() => setOpen((o) => !o)}
        className={
          sheet
            ? "flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 px-0.5 py-1 active:scale-90"
            : "flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[11px] px-3 font-mono text-[13px] font-medium" + (lit ? "" : " hover:bg-surface")
        }
        style={{ color: lit ? "var(--signal)" : "var(--dim)", background: !sheet && lit ? "var(--signal-dim)" : undefined }}
      >
        <MoreIcon size={sheet ? 22 : 18} aria-hidden="true" />
        <span className="sr-only">More</span>
      </button>
      {open &&
        (sheet
          ? createPortal(
              <>
                <div aria-hidden="true" className="fixed inset-0 z-50 bg-black/50" />
                {list}
              </>,
              document.body
            )
          : list)}
    </div>
  );
}

function InstallItem({ sheet, close }: { sheet: boolean; close: () => void }) {
  const mode = useInstallMode();
  const [help, setHelp] = useState(false);
  if (!mode) return null;
  const tap = () => {
    if (mode === "ios") return setHelp((h) => !h);
    close();
    void promptInstall();
  };
  return (
    <li>
      <button type="button" onClick={tap} aria-expanded={mode === "ios" ? help : undefined} aria-label="Install app" title="Install app" className={itemCls(sheet)} style={{ color: "var(--ink)" }}>
        <Smartphone size={sheet ? 20 : 17} aria-hidden="true" />
      </button>
      {help && (
        <p className="px-3 pb-2 font-mono text-[12px] leading-relaxed text-dim">
          Tap <Share size={13} aria-label="Share" className="inline align-[-2px]" /> then “Add to Home Screen”.
        </p>
      )}
    </li>
  );
}
