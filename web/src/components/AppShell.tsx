// App frame: CRT background layers + responsive nav + the react-router
// <Outlet/> for screen content.
//
// Background layers ported from realufo-handoff/RealUFO.dc.html lines 68-70:
//   - radial-glow gradient (line 68) — added here (not in theme.css) per the
//     task brief; the other two layers reuse Task 12's `.crt-grain`/`.crt-scan`
//     classes from theme.css.
//   - `.crt-grain` (line 69) — always rendered.
//   - `.crt-scan` (line 70) — conditional on ThemeProvider's `scanlines` state
//     (the prototype wires this to the same toggle via `sc-if`).
//
// Nav layering matches the prototype exactly: `data-topnav` (line 80) and
// `data-bottomtab` (line 393) ARE device-gated (isDesktop/isMobile), but
// `data-appbar` (line 100) has NO `sc-if` of its own — it renders on every
// device size, inside `<main data-scroll>`, above the screen content. On
// desktop it sits as a secondary sticky bar under TopNav carrying the back
// button + per-screen title (needed since TopNav itself has no back
// affordance for detail screens like /doc/:id).
//
// `<PageTitleProvider>` (Task 23b — lib/pageTitle.tsx) wraps AppBar + the
// Outlet screens together, right here, so it's an ancestor of both: AppBar
// reads the live `{title,sub}` from context, and whichever screen the
// router mounts into `<Outlet/>` pushes its own contextual value into that
// same context via `useSetPageTitle`. This replaces the old purely
// path-based `headerForPath`/`documentTitleForPath` lookup (navItems.ts),
// which had no way to reflect a detail screen's actually-loaded data (every
// /doc/:id showed the same generic "FILE", regardless of record).
import { useEffect, useRef, type CSSProperties } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { WifiOff } from "lucide-react";
import SiteFooter from "./SiteFooter";
import DawnFooter from "./DawnFooter";
import { FooterLinksProvider } from "../lib/footerLinks";
import { useMediaQuery } from "../lib/useMediaQuery";
import { useHideOnScroll } from "../lib/useHideOnScroll";
import { scrollKey, useScrollMemory } from "../lib/useScrollMemory";
import { useTheme } from "../theme/useTheme";
import { PageTitleProvider } from "../lib/pageTitle";
import { useStale } from "../lib/offline";
import { saveLastRoute } from "../lib/resumeRoute";
import { OverlayHost } from "../overlays/OverlayProvider";
import { TopNav } from "./TopNav";
import { AppBar } from "./AppBar";
import { BottomTab } from "./BottomTab";
import { activeTabForPath, canBackForPath, goBack, ownsH1, rememberTabUrl } from "./navItems";

export function AppShell() {
  const isDesktop = useMediaQuery("(min-width:900px)");
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { scanlines } = useTheme();
  const stale = useStale();

  const activeTab = activeTabForPath(pathname, search);
  // canBack ports the prototype's `hist.length>0` (back only on detail
  // screens — switching top-level tabs resets its history) — see
  // navItems.ts's canBackForPath doc comment.
  const canBack = canBackForPath(pathname);

  // Nav auto-hide (MOBILE only): the AppBar/BottomTab slide away in
  // proportion to scroll travel — down hides gradually, up brings them back,
  // near the top they always show (useHideOnScroll returns a 0..1 progress,
  // not a toggle). DESKTOP TopNav is ALWAYS visible (Hector 2026-10-27:
  // "nav should be shown in desktop all the time") — it gets hideProgress 0
  // below, never the hook's progress.
  // BottomTab is an overlay (absolute, not in flow) so hiding it never
  // reflows <main> — a resizing scroll container clamps scrollTop and would
  // feed a fake "scroll up" back into the hook. Its measured height is
  // published as --bnav-h (screen bottom padding) and --bnav-y (what sticky
  // bottom bars like Thread's reply bar offset by: the *visible* part of the
  // tab bar, shrinking with the hide progress).
  const scrollRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const bnavRef = useRef<HTMLDivElement>(null);
  // useScrollMemory runs first (layout effect) so the hide hook starts from
  // the restored scrollTop and doesn't read the jump as a scroll-down.
  const key = scrollKey(pathname, search);
  useScrollMemory(scrollRef, key);
  const navHide = useHideOnScroll(scrollRef, true, key);
  useEffect(() => rememberTabUrl(pathname, search), [pathname, search]);
  // Installed PWA: remember where the user is so a cold start (e.g. Android
  // killing the app while a PDF is in the foreground) can resume here
  // instead of resetting to the homepage — see lib/resumeRoute.ts.
  useEffect(() => saveLastRoute(pathname + search), [pathname, search]);

  // Route change: move focus to the new page's <main> (screen readers announce
  // it, Tab starts there). Not on first load, and not when focus is still on a
  // control inside the page that survived the change (map dots, year bars).
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = "";
    const a = document.activeElement;
    if (a && a !== document.body && mainRef.current?.contains(a)) return;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const nav = bnavRef.current;
    const shell = shellRef.current;
    if (!nav || !shell || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => shell.style.setProperty("--bnav-h", `${nav.offsetHeight}px`));
    ro.observe(nav);
    return () => {
      ro.disconnect();
      shell.style.removeProperty("--bnav-h");
    };
  }, [isDesktop]);

  return (
    // PageTitleProvider wraps the WHOLE shell so both the desktop TopNav (which
    // now shows the contextual title/sub) AND the routed screens (which set it
    // via useSetPageTitle) are inside it. On desktop the AppBar is not rendered
    // — TopNav is the single merged bar; on mobile TopNav is absent and the
    // AppBar is the top bar.
    <PageTitleProvider>
      <FooterLinksProvider>
        <div data-app-shell className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-bg">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              background:
                "radial-gradient(1200px 500px at 78% -8%, var(--signal-dim), transparent 60%), radial-gradient(900px 500px at 10% 108%, color-mix(in srgb, var(--cyan) 6%, transparent), transparent 55%)",
            }}
          />
          <a
            href="#main"
            onClick={(e) => {
              e.preventDefault();
              mainRef.current?.focus();
            }}
            className="sr-only z-[80] rounded-[11px] bg-signal px-4 py-3 font-mono text-[12px] font-bold text-on-signal focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
          >
            Skip to content
          </a>
          <div aria-hidden="true" className="crt-grain" />
          {scanlines && <div aria-hidden="true" className="crt-scan" />}

          <div
            ref={shellRef}
            data-shell
            className="relative z-10 flex min-h-0 flex-1 flex-col"
            style={{ "--bnav-y": `calc(var(--bnav-h, 0px) * ${(1 - navHide.progress).toFixed(3)})` } as CSSProperties}
          >
            {isDesktop && (
              <TopNav activeTab={activeTab} hideProgress={0} />
            )}

            {/* The scroller is a div: <main> is the screen itself, so the footer
                can sit outside it while still scrolling with the page. */}
            <div
              ref={scrollRef}
              data-scroll
              className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {!isDesktop && (
                <AppBar canBack={canBack} onBack={() => goBack(navigate, pathname)} showBrand={!canBack} hideProgress={navHide.progress} h1={!ownsH1(pathname)} />
              )}

              <div
                data-screenpad
                className="relative px-4 pt-4"
                style={{ paddingBottom: "calc(2.5rem + var(--bnav-h, 0px))" }}
              >
                {stale && (
                  <div
                    role="status"
                    className="mb-3 flex items-center justify-center gap-2 rounded-[10px] border border-line bg-bg2 px-3 py-2 font-mono text-[11px] text-dim"
                  >
                    <WifiOff size={13} aria-hidden="true" />
                    Offline — showing saved copy
                  </div>
                )}
                <main ref={mainRef} id="main" tabIndex={-1} className="outline-none">
                  <Outlet />
                </main>
                <SiteFooter />
                <DawnFooter />
              </div>
            </div>

            {!isDesktop && <BottomTab ref={bnavRef} activeTab={activeTab} hideProgress={navHide.progress} />}
          </div>

          {/* Overlays (Composer/MediaViewer/Toast) mount INSIDE the
              router tree — the Composer calls useNavigate() (to jump to a newly
              created /thread/:id), which throws without a <Router> ancestor. They
              are fixed-position (z-70+) so DOM placement here doesn't affect
              layout; being inside AppShell (a route element) gives them the router
              context. OverlayProvider still wraps RouterProvider in App.tsx, so the
              context is available here. */}
          <OverlayHost />
        </div>
      </FooterLinksProvider>
    </PageTitleProvider>
  );
}

export default AppShell;
