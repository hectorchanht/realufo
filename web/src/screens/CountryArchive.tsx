// /archive/:country — country archives migrated from the original static
// edition in the 2026-12-16 phased 301-merge; text shared with the Worker's
// crawler body (worker/lib/countryArchives.ts).
import { useParams } from "react-router-dom";
import { COUNTRY_ARCHIVES, countryArchiveHtml } from "../../../worker/lib/countryArchives";
import { LegalPage } from "./Privacy";
import NotFound from "./NotFound";

export default function CountryArchive() {
  const { country = "" } = useParams();
  const c = COUNTRY_ARCHIVES[country];
  const html = c && countryArchiveHtml(country);
  if (!c || !html) return <NotFound />;
  return <LegalPage title={c.title} html={html} />;
}
