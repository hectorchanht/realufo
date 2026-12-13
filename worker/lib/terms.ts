// /terms text: one trusted HTML constant shared by the crawler body
// (worker/lib/pages.ts) and the SPA screen (web/src/screens/Terms.tsx).
export const TERMS_UPDATED = "2026-12-08";

export const TERMS_HTML = `
<p>RealUFO (realufo.org) is an independent, non-commercial archive of declassified, public-domain UAP records. By using the site you agree to these terms.</p>
<h2>The archive</h2>
<ul>
<li><b>Source records.</b> Files come from public U.S. government releases (war.gov, AARO, NARA, NASA and others). RealUFO is not affiliated with or endorsed by any government agency.</li>
<li id="reuse"><b>Reusing files.</b> U.S. federal records are public domain (17 U.S.C. § 105): copy and reuse them freely, no licence needed; please credit the issuing agency. Files from other governments keep their source's licence; each file links to its original release.</li>
<li><b>No warranty.</b> The site is provided as-is. AI summaries, TL;DRs and Ask answers are generated automatically and can be wrong; check the original file before relying on them.</li>
</ul>
<h2>What you post</h2>
<ul>
<li>You are responsible for the comments, threads, votes and images you post. Everything you post is public.</li>
<li>Don't post anything illegal, infringing, harassing, sexual, or personal information about others. Only upload images you have the right to share.</li>
<li>By posting, you let RealUFO display and share that content on the site and on its social accounts.</li>
<li>We may remove content or limit access at any time. Child sexual abuse material is reported to the authorities.</li>
</ul>
<h2>Social accounts</h2>
<p>RealUFO posts archive content to its own accounts on X, Bluesky, Facebook, Instagram, Threads, YouTube and TikTok, subject to each platform's terms. See the <a href="/privacy">privacy policy</a> for how the site handles data.</p>
<h2>Liability and changes</h2>
<p>To the extent the law allows, RealUFO is not liable for any loss arising from use of the site. These terms may change; the date below shows the latest version. Questions or takedown requests: <a href="mailto:hello@realufo.org">hello@realufo.org</a>.</p>
<p>Last updated ${TERMS_UPDATED}.</p>
`;

// Image licence metadata for ImageObject JSON-LD (Google image metadata:
// creator, creditText, license, acquireLicensePage, copyrightNotice). The
// record's own `license` column owns the fact; the #reuse item above is the
// human-readable page every image points to.
// creator is a plain Organization: Google's image-metadata check accepts only
// Person/Organization there and flagged GovernmentOrganization as "Invalid
// object type for field 'creator'" (GSC 2026-12-10). publisher keeps the subtype.
export const TERMS_REUSE_PATH = "/terms#reuse";
export const PUBLIC_DOMAIN_MARK = "https://creativecommons.org/publicdomain/mark/1.0/";

export function imageRights(license: string | null | undefined, agency: string | null | undefined, origin: string) {
  const usgov = !license || license === "public-domain-usgov";
  const who = agency?.trim() || (usgov ? "U.S. Government" : "");
  const reuse = origin + TERMS_REUSE_PATH;
  return {
    creator: who ? { "@type": "Organization", name: who } : undefined,
    creditText: who || undefined,
    license: usgov ? PUBLIC_DOMAIN_MARK : reuse,
    acquireLicensePage: reuse,
    copyrightNotice: usgov
      ? `Public domain: U.S. government work (17 U.S.C. § 105)${who ? `, ${who}` : ""}`
      : `${who || "Source agency"}; reuse under the source's licence`,
  };
}
