// "In the news" strip: UAP/UFO and spaceflight headlines from the Spaceflight
// News API, via /api/top-picks/space-news (worker/routes/topPicks.ts).
// Supplementary by design: loaded after the page, skeleton while in flight,
// and on any failure (status "fallback", or a network error) it renders
// nothing, so the host page never shows a blank or broken block.
import { ArrowUpRight } from "lucide-react";
import { useSpaceNews } from "../api/queries";

const SNAPI_HOME = "https://www.spaceflightnewsapi.net/";
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function SpaceNews() {
  const { data, isLoading } = useSpaceNews();
  if (isLoading) {
    return (
      <section aria-label="In the news" className="mb-6" data-testid="space-news-loading">
        <div role="status" aria-label="Loading" className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} aria-hidden="true" className="skel h-[52px] rounded-[14px] border border-line" />
          ))}
        </div>
      </section>
    );
  }
  if (!data || !data.items.length) return null;
  return (
    <section aria-labelledby="space-news" className="mb-6" data-source={data.source} data-status={data.status}>
      <div className="mx-0.5 mb-3 flex items-baseline justify-between">
        <h2 id="space-news" className="font-pixel text-[9px] font-normal uppercase tracking-[1px] text-faint">
          ◆ In the news
        </h2>
        <a href={SNAPI_HOME} target="_blank" rel="noopener noreferrer" className="font-mono text-[10.5px] text-faint hover:text-signal">
          via Spaceflight News API
        </a>
      </div>
      <ul className="flex flex-col gap-3">
        {data.items.map((n) => (
          <li key={n.id}>
            <a href={n.url} target="_blank" rel="noopener noreferrer" className="group inline-flex items-start gap-1 text-[14px] font-semibold leading-[1.45] text-ink hover:text-signal">
              <span>{n.title}</span>
              <ArrowUpRight aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-faint group-hover:text-signal" />
            </a>
            <p className="mt-0.5 font-mono text-[10.5px] text-faint">
              {n.site} · <time dateTime={n.publishedAt}>{fmtDate(n.publishedAt)}</time>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
