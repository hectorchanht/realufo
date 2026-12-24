// StrangeDocs showcase data (Hector 2026-12-24). Build-time snapshot of
// verified+reviewed records only — see scripts/strangedocs-snapshot.mjs for
// the guardrail. Rendering from the committed snapshot means the section
// never blanks when strangedocs.com is unreachable; an empty snapshot hides
// the section entirely rather than showing an empty shell.
import snapshot from "./strangedocs-snapshot.json";

export interface StrangeDoc {
  id: string;
  title: string;
  link: string;
  date: string;
  summary: string;
  topic: string;
}

export const STRANGE_DOCS: StrangeDoc[] = (snapshot.items as StrangeDoc[]).filter(
  (i) => i.id && !i.id.startsWith("watch-") && !i.id.startsWith("claim-") && i.link.startsWith("https://strangedocs.com/doc/"),
);

export const STRANGE_LABEL = "From Strange Docs — our sister archive of declassified files";
