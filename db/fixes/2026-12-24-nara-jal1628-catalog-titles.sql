-- NARA JAL 1628: restore four catalog titles, verbatim after our "JAL 1628: " context prefix
-- (fidelity eval, agent-board tools/fidelity-eval, rule conv-420). The same UPDATEs were written in
-- 2026-12-08-nara-jal1628-catalog-titles.sql but never reached live D1: that file predates the
-- db-fixes workflow, which runs only newly added files. Titles read 2026-12-24 from
-- catalog.archives.gov/id/<naId> (naIds 40587003, 40587480, 40587486, 40587497).
-- Applied by .github/workflows/db-fixes.yml when this file reaches main.
-- Revert: add a new fix file with the commented UPDATEs at the bottom.

UPDATE records SET title=
'JAL 1628: Transcript: Interview with Capt. Terauchi by Dick Gordon, 1/2/87'
WHERE id IN ('NARA-JAL1628-733667-001-008');

UPDATE records SET title=
'JAL 1628: Explanation of split beacon target'
WHERE id IN ('NARA-JAL1628-733667-001-023');

UPDATE records SET title=
'JAL 1628: News releases, FAA public affairs'
WHERE id IN ('NARA-JAL1628-733667-001-024');

UPDATE records SET title=
'JAL 1628: Record of Communication with FAA administrator, and with U.S. Air Force'
WHERE id IN ('NARA-JAL1628-733667-001-025');

-- UPDATE records SET title='JAL 1628: transcript of FAA interview with Capt. Terauchi by Dick Gordon (2 Jan 1987)' WHERE id IN ('NARA-JAL1628-733667-001-008');
-- UPDATE records SET title='JAL 1628: FAA explanation of the split beacon target' WHERE id IN ('NARA-JAL1628-733667-001-023');
-- UPDATE records SET title='JAL 1628: FAA public affairs news releases' WHERE id IN ('NARA-JAL1628-733667-001-024');
-- UPDATE records SET title='JAL 1628: record of communication with the FAA administrator and the U.S. Air Force' WHERE id IN ('NARA-JAL1628-733667-001-025');
