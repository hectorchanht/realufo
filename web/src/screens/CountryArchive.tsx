// /archive/:country — country archives migrated from the original static
// edition in the 2026-12-16 phased 301-merge; editorial text shared with
// the Worker's crawler body (worker/lib/countryArchives.ts), record catalog
// live from GET /api/country/:slug (same builder renders both).
import { useParams } from "react-router-dom";
import { COUNTRY_ARCHIVES, countryArchiveHtml } from "../../../worker/lib/countryArchives";
import { useCountryArchive } from "../api/queries";
import { LegalPage } from "./Privacy";
import NotFound from "./NotFound";

export default function CountryArchive() {
  const { country = "" } = useParams();
  const c = COUNTRY_ARCHIVES[country];
  const live = useCountryArchive(c ? country : "");
  if (!c) return <NotFound />;
  // Editorial renders immediately; the catalog section swaps in when the
  // fetch lands (error → the builder's honest sync-pending line).
  const html = countryArchiveHtml(country, live.data ?? (live.isError ? null : "loading"));
  if (!html) return <NotFound />;
  return <LegalPage title={c.title} html={html} />;
}
