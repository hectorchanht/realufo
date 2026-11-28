// /developers — public API v1 documentation for third-party developers.
// Read-only, keyless, CORS-open. Code samples are copy-pasteable curl.
import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { useSetPageTitle } from "../lib/pageTitle";

const Code = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto rounded border border-line bg-surface p-3 font-mono text-[12px] leading-[1.5] text-ink">
    <code>{children}</code>
  </pre>
);

const H2 = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="mb-2 mt-8 scroll-mt-24 font-mono text-[11px] font-semibold uppercase tracking-[.5px] text-ink">{children}</h2>
);

// Section jumper: horizontal chip row on mobile, floating rail on desktop.
// Active section highlighted via IntersectionObserver.
const SECTIONS = [
  { id: "try-it-live", label: "Try it live" },
  { id: "quickstart", label: "Quickstart" },
  { id: "envelope", label: "Envelope" },
  { id: "endpoints", label: "Endpoints" },
  { id: "example", label: "Example" },
  { id: "recipes", label: "Recipes" },
  { id: "limits", label: "Limits" },
  { id: "webhooks", label: "Webhooks" },
  { id: "embed", label: "Embed" },
  { id: "sdks", label: "SDKs" },
  { id: "mcp-server", label: "MCP" },
  { id: "terms", label: "Terms" },
];

function Jumper() {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (es) => { for (const e of es) if (e.isIntersecting) setActive(e.target.id); },
      { rootMargin: "-25% 0px -65% 0px" }
    );
    SECTIONS.forEach(({ id }) => { const el = document.getElementById(id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, []);
  const chip = "flex-none rounded-full px-3 py-2 font-mono text-[11px] transition";
  const on = "bg-signal text-bg";
  const off = "text-dim hover:bg-surface hover:text-ink";
  return (
    <>
      <nav aria-label="Page sections" className="mb-2 flex gap-2 overflow-x-auto pb-2 lg:hidden">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={`${chip} ${active === s.id ? on : off}`}>{s.label}</a>
        ))}
      </nav>
      <nav aria-label="Page sections" className="fixed right-6 top-[30%] z-10 hidden w-36 flex-col gap-0.5 lg:flex">
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className={`rounded px-2 py-1 font-mono text-[11px] transition ${
              active === s.id ? "bg-surface font-semibold text-signal" : "text-faint hover:text-ink"
            }`}
          >
            {s.label}
          </a>
        ))}
      </nav>
    </>
  );
}

const Endpoint = ({ method, path, desc }: { method: string; path: string; desc: string }) => (
  <li className="flex flex-wrap items-baseline gap-x-3 py-2">
    <span className="font-mono text-[11px] font-bold text-signal">{method}</span>
    <code className="font-mono text-[12px] text-ink">{path}</code>
    <span className="text-dim">{desc}</span>
  </li>
);

const PRESET_GROUPS: { label: string; items: { label: string; path: string; desc: string }[] }[] = [
  {
    label: "Records",
    items: [
      { label: "Search records", path: "/api/v1/records?q=roswell&per_page=3", desc: "Full-text search over titles, summaries and OCR page text" },
      { label: "Random record", path: "/api/v1/records?sort=random&per_page=1", desc: "Shuffled — a different record every call, never cached" },
      { label: "Filter: AARO videos", path: "/api/v1/records?agency=AARO&type=video&per_page=3", desc: "Faceted filter: agency + file type" },
      { label: "One record (full detail)", path: "/api/v1/records/DOW-UAP-PR057a", desc: "Assets, release, series, related, AI summary, TL;DR, topics" },
      { label: "Record OCR text", path: "/api/v1/records/DOE-UAP-D004/text", desc: "Page-by-page OCR text of a PDF" },
    ],
  },
  {
    label: "Cases",
    items: [
      { label: "Case stories", path: "/api/v1/cases", desc: "Slug + title list (Roswell, Tic Tac, …)" },
      { label: "One case + sources", path: "/api/v1/cases/roswell", desc: "Timeline and resolved source documents" },
    ],
  },
  {
    label: "Hubs",
    items: [
      { label: "All hubs", path: "/api/v1/hubs", desc: "Curated hubs: agency, location, release, decade, topic" },
      { label: "One hub", path: "/api/v1/hubs/release/1", desc: "A hub with its records" },
    ],
  },
  {
    label: "Releases & archives",
    items: [
      { label: "Releases", path: "/api/v1/releases", desc: "war.gov release list with file counts" },
      { label: "Archives (facets)", path: "/api/v1/archives", desc: "Filter facets: releases, kinds, agencies, decades, locations" },
    ],
  },
  {
    label: "More",
    items: [
      { label: "Short clips", path: "/api/v1/shorts?per_page=3", desc: "Declassified video clips" },
      { label: "API usage", path: "/api/v1/usage", desc: "Aggregate usage, last 30 days (no IPs logged)" },
    ],
  },
];
const FLAT_PRESETS = PRESET_GROUPS.flatMap((g) => g.items);

// Live API console: runs real GET requests against the production API and
// pretty-prints the JSON. Relative URLs so it works on realufo.org as served.
function Playground() {
  const [path, setPath] = useState(FLAT_PRESETS[0].path);
  const [out, setOut] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = FLAT_PRESETS.find((p) => p.path === path);
  const run = async () => {
    setBusy(true);
    setErr(null);
    setOut(null);
    try {
      const res = await fetch(path);
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch { /* non-JSON: show raw */ }
      if (pretty.length > 6000) pretty = pretty.slice(0, 6000) + "\n… (truncated)";
      setOut(`HTTP ${res.status}\n\n${pretty}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-[680px] rounded border border-line bg-surface p-3">
      <div data-scroll className="mb-2 flex gap-2 overflow-x-auto pb-1 [&>*]:flex-none">
        <select
          aria-label="Example request"
          className="max-w-full rounded border border-line bg-canvas px-2 py-1 font-mono text-[12px] text-ink"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        >
          {PRESET_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.items.map((p) => (
                <option key={p.path} value={p.path}>{p.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          onClick={run}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded border border-line bg-signal px-3 py-1 font-mono text-[12px] font-bold text-canvas disabled:opacity-50"
        >
          {busy ? "…" : (<><Play size={12} strokeWidth={2.5} aria-hidden="true" />Run</>)}
        </button>
      </div>
      {active && <p className="mb-2 font-mono text-[11px] text-faint">{active.desc}</p>}
      <input
        aria-label="Request path"
        className="mb-2 w-full rounded border border-line bg-canvas px-2 py-1 font-mono text-[12px] text-ink"
        value={path}
        onChange={(e) => setPath(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) run(); }}
        spellCheck={false}
      />
      {err && <p className="font-mono text-[12px] text-red">Error: {err}</p>}
      {out && (
        <pre className="max-h-[320px] overflow-auto rounded border border-line bg-canvas p-3 font-mono text-[12px] leading-[1.5] text-ink">
          <code>{out}</code>
        </pre>
      )}
      {!out && !err && <p className="text-[12px] text-faint">Pick a preset or type any GET path, then Run. Responses are truncated at 6 KB.</p>}
    </div>
  );
}

// Liveness signal: total API calls in the last 7 days, from /api/v1/usage.
// Silent on failure (fresh deploy before the 0044 migration, offline, …).
function ApiPulse() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/v1/usage");
        if (!res.ok) return;
        const { data } = await res.json();
        const cutoff = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
        const total = (data as { day: string; hits: number }[])
          .filter((r) => r.day >= cutoff)
          .reduce((n, r) => n + r.hits, 0);
        if (live && total > 0) setText(`${total.toLocaleString()} API calls in the last 7 days`);
      } catch { /* silent */ }
    })();
    return () => { live = false; };
  }, []);
  if (!text) return null;
  return (
    <p className="mt-3 inline-flex items-center gap-2 rounded border border-line bg-surface px-3 py-2 font-mono text-[12px] text-dim">
      <span className="inline-block h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
      {text}
    </p>
  );
}

export default function Developers() {
  useSetPageTitle("DEVELOPERS", "", "Developers");
  return (
    <div data-screen="developers" style={{ animation: "fadeup .3s ease both" }}>
      <h1 className="mb-2 text-[19px] font-bold leading-[1.3] text-ink">Developers</h1>
      <p className="max-w-[680px] text-[14px] leading-[1.6] text-dim">
        The RealUFO Public API is a read-only JSON API over the whole archive — every declassified record, case story,
        release and hub the site renders. No API keys, no signup.{" "}
        <a className="text-signal hover:underline" href="/api/v1/openapi.json">OpenAPI spec</a>
      </p>
      <ApiPulse />
      <Jumper />

      <H2 id="try-it-live">Try it live</H2>
      <Playground />

      <H2 id="quickstart">Quickstart</H2>
      <Code>{`# search the archive
curl "https://realufo.org/api/v1/records?q=roswell&per_page=5"

# one record, full detail
curl "https://realufo.org/api/v1/records/DOW-UAP-PR057a"

# OCR full text of a record
curl "https://realufo.org/api/v1/records/DOE-UAP-D004/text"`}</Code>

      <H2 id="envelope">Envelope</H2>
      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Every v1 response is <code className="font-mono text-[12px] text-ink">{"{ data, meta }"}</code>. List endpoints add{" "}
        <code className="font-mono text-[12px] text-ink">meta.total / meta.page / meta.per_page</code>. Errors are{" "}
        <code className="font-mono text-[12px] text-ink">{"{ error }"}</code> with the matching HTTP status.
        Documented fields are additive-only: new fields may appear, documented ones never change type or disappear.
      </p>

      <H2 id="endpoints">Endpoints</H2>
      <ul className="max-w-[680px] divide-y divide-line text-[14px]">
        <Endpoint method="GET" path="/api/v1/records" desc="Search + filter. Params: q, archive, type, agency, location, year, decade, release, sort (new, az, release, old, recent, random), has (text,ai,moments,featured), page, per_page (max 100)" />
        <Endpoint method="GET" path="/api/v1/records/:id" desc="Full detail: assets (with SHA-256 hashes), release, series, related, AI summary, TL;DR, topics, hubs" />
        <Endpoint method="GET" path="/api/v1/records/:id/text" desc="OCR pages of a record" />
        <Endpoint method="GET" path="/api/v1/archives" desc="Filter facets: releases, kinds, agencies, decades, locations" />
        <Endpoint method="GET" path="/api/v1/releases" desc="war.gov release list with file counts" />
        <Endpoint method="GET" path="/api/v1/cases" desc="Case stories (slug + title)" />
        <Endpoint method="GET" path="/api/v1/cases/:slug" desc="One case story with resolved sources" />
        <Endpoint method="GET" path="/api/v1/shorts" desc="Short clips. Params: q, page, per_page" />
        <Endpoint method="GET" path="/api/v1/hubs" desc="Curated hubs: agency, location, release, decade, topic" />
        <Endpoint method="GET" path="/api/v1/hubs/:kind/:slug" desc="One hub with its records" />
        <Endpoint method="GET" path="/api/v1/usage" desc="Aggregate API usage, last 30 days (no IPs or user agents logged)" />
      </ul>

      <H2 id="example">Example</H2>
      <Code>{`$ curl "https://realufo.org/api/v1/records?q=tictac&per_page=1"
{"data": [{"id": "AARO-SASC_AARO_Open_Hearing_Case_Slides_19Nov2024",
"archive": "aaro", "agency": "AARO",
"title": "SASC AARO Open Hearing Case Slides 19Nov2024",
"kind": "pdf", "incident_date": null,
"thumb": "https://assets.realufo.org/pdf-thumbs/aaro/…"}],
"meta": {"total": 2, "page": 1, "per_page": 1}}`}</Code>

      <H2 id="recipes">Recipes</H2>
      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Copy-paste starters for the common jobs.
      </p>
      <Code>{`# a random record (never cached — bots, "surprise me" buttons)
curl "https://realufo.org/api/v1/records?sort=random&per_page=1"

# every video AARO published
curl "https://realufo.org/api/v1/records?agency=AARO&type=video&per_page=100"

# a case story with its source documents
curl "https://realufo.org/api/v1/cases/roswell"

# OCR text of a record (page by page)
curl "https://realufo.org/api/v1/records/DOE-UAP-D004/text"`}</Code>

      <H2 id="limits">Limits</H2>
      <p className="max-w-[680px] text-[14px] leading-[1.6] text-dim">
        600 requests per 60 seconds per IP (<code className="font-mono text-[12px] text-ink">429</code> +{" "}
        <code className="font-mono text-[12px] text-ink">Retry-After</code> past that). CORS is open (
        <code className="font-mono text-[12px] text-ink">Access-Control-Allow-Origin: *</code>), so browser apps can call
        it directly. List responses cache at the edge for 5 minutes; details for 10.
      </p>

      <H2 id="webhooks">Webhooks</H2>
      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Don’t poll — subscribe. RealUFO POSTs signed JSON to your URL when records appear (
        <code className="font-mono text-[12px] text-ink">records.created</code>) or a new war.gov release lands (
        <code className="font-mono text-[12px] text-ink">release.created</code>). Verify{" "}
        <code className="font-mono text-[12px] text-ink">X-RealUFO-Signature</code> (HMAC-SHA256 of the body with your
        secret). Manage a subscription with the secret from creation, sent as{" "}
        <code className="font-mono text-[12px] text-ink">X-Webhook-Secret</code>.
      </p>
      <Code>{`# subscribe
curl -X POST https://realufo.org/api/v1/webhooks \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com/hook","events":["release.created"]}'
# → {"data":{"id":"wh_…","url":"…","events":["release.created"],"secret":"…"}}

# payload posted to your URL
{"event":"release.created","delivered_at":"…",
 "data":{"no":7,"date":"2026-09-30","file_count":42}}

# delete
curl -X DELETE https://realufo.org/api/v1/webhooks/wh_… \\
  -H "X-Webhook-Secret: …"`}</Code>

      <H2 id="embed">Embed</H2>      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Put the archive on your site: a live "latest release" badge that links back to realufo.org. Free distribution.
      </p>
      <Code>{`<iframe src="https://realufo.org/embed/badge"
  width="320" height="96" style="border:0"
  loading="lazy" title="Latest RealUFO release"></iframe>
<!-- ?theme=light for light pages -->`}</Code>
      <p className="mb-2 mt-3 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Or embed a single record card — thumbnail, title, agency and date, linking to its doc page:
      </p>
      <Code>{`<iframe src="https://realufo.org/embed/card/DOW-UAP-PR057a"
  width="360" height="180" style="border:0"
  loading="lazy" title="RealUFO record"></iframe>`}</Code>

      <H2 id="sdks">SDKs</H2>
      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Thin clients, zero dependencies. Source in the{" "}
        <a className="text-signal hover:underline" href="https://github.com/hectorchanht/realufo/tree/main/sdk">sdk/</a>{" "}
        directory of the repo.
      </p>
      <Code>{`npm install realufo        # JavaScript / TypeScript
pip install realufo        # Python

import { RealUFO } from "realufo";
const api = new RealUFO();
const { data } = await api.records({ q: "tic tac" });
const full = await api.record("DOW-UAP-PR057a");  // detail + summary + related
const pages = await api.text("DOE-UAP-D004");     // OCR pages

from realufo import RealUFO
api = RealUFO()
page = api.records(q="tic tac")
full = api.record("DOW-UAP-PR057a")
pages = api.text("DOE-UAP-D004")`}</Code>

      <H2 id="mcp-server">MCP server</H2>
      <p className="mb-2 max-w-[680px] text-[14px] leading-[1.6] text-dim">
        Query the archive from Claude Desktop, Claude Code and other MCP clients. Zero dependencies, plain Node 18+.{" "}
        <a className="text-signal hover:underline" href="https://www.npmjs.com/package/realufo-mcp">npm: realufo-mcp</a>{" "}
        — source in the{" "}
        <a className="text-signal hover:underline" href="https://github.com/hectorchanht/realufo/tree/main/mcp">mcp/</a>{" "}
        directory of the repo.
      </p>
      <Code>{`{
  "mcpServers": {
    "realufo": {
      "command": "npx",
      "args": ["-y", "realufo-mcp"]
    }
  }
}`}</Code>

      <H2 id="terms">Terms</H2>
      <p className="max-w-[680px] text-[14px] leading-[1.6] text-dim">
        The records are declassified public documents; the archive mirrors official sources verbatim. If you re-present
        mirrored fields, keep their values exact — don't relabel an official value as a different one. AI summaries and
        TL;DRs are site-generated. Attribution to realufo.org is appreciated. Questions:{" "}
        <a className="text-signal hover:underline" href="mailto:hello@realufo.org">hello@realufo.org</a>.
      </p>
    </div>
  );
}
