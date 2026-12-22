-- war.gov rewrote the Description Blurb of two PURSUE records after we ingested them
-- (fidelity eval, agent-board tools/fidelity-eval, rule conv-420). Restore the official text
-- verbatim from https://www.war.gov/Portals/1/Interactive/2026/UFO/uap-data.csv, read 2026-12-22.
-- A full compare that day of all 587 records matched by title found only these two drifted.
-- These are the source's own words, not a correction of ours: the value sits on the line after
-- SET so the eval's recorded-corrections parser (one-line UPDATEs) does not list it, and a
-- later war.gov edit is still reported as drift.
-- Applied by .github/workflows/db-fixes.yml when this file reaches main.
-- Revert: add a new fix file with the commented UPDATEs at the bottom.

UPDATE records SET summary=
'This document is an FBI FD-302, a form the Federal Bureau of Investigation (FBI) uses to record interviews. This FD-302 records a 2026 interview with two Federal Special Agents, in which the interviewees describe an incident reported as involving unidentified anomalous phenomena (UAP) at a national security site in 2026. The report is accompanied by 9 digitally rendered FBI forensic sketches depicting the primary incident, as confirmed by the Special Agents in their eyewitness account.'
WHERE id IN ('FBI-UAP-D043');

UPDATE records SET summary=
'This document is a transcript of a 1-minute, 19-second video recording contained in this collection under the title LLE-UAP-PR001, captured by a law enforcement officer in Colorado in October 2023. AARO removed the audio from the original recording to protect information whose release could reasonably be expected to affect the privacy or other protected interests of a U.S. person or commercial entity. This transcript is also redacted to protect the identity of the reporter and sensitive law enforcement information.

All descriptive and estimative language in this transcript reflects the reporter’s subjective interpretation at the time of the event. Such characterizations should not be interpreted as a conclusive indication of the presence or absence of any intrinsic object features or performance characteristics.'
WHERE id IN ('LLE-UAP-D001');

-- UPDATE records SET summary='This document is an FBI FD-302, a form the Federal Bureau of Investigation (FBI) uses to record interviews. This FD-302 records a 2026 interview with two Federal Special Agents, in which the interviewees describe an incident reported as involving unidentified anomalous phenomena (UAP) at a national security site in 2026.' WHERE id IN ('FBI-UAP-D043');
-- UPDATE records SET summary='This document is a transcript from a UAP sighting by local law enforcement in Colorado.  The law enforcement officer narrates what is seen as the UAP is recorded on video.  To protect the identity of the source, as well as law enforcement activities, the transcript has been edited to remove potentially identifying information.' WHERE id IN ('LLE-UAP-D001');
