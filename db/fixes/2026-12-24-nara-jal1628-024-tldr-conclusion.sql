-- The TL;DR regenerated after 2026-12-24-nara-jal1628-catalog-titles.sql said "No official conclusion
-- in the file" and "radar showed unknown target". The FAA releases of 5 March 1987 in that PDF say the
-- second target was "a split radar return from the JAL Boeing 747", that FAA "was unable to confirm the
-- event", and that the captain's 11 January 1987 sighting was "most likely caused by ice crystals".
-- Applied by .github/workflows/db-fixes.yml when this file reaches main.
-- Revert: add a new fix file with the commented UPDATE at the bottom.

UPDATE record_tldr SET bullets='["FAA news releases, 1986-87, on JAL 1628, Alaska, incident 17 Nov 1986.","Crew described erratic lights; FAA said the second radar target was a split return from the JAL 747.","FAA could not confirm the event; it blamed likely ice crystals for the captain''s 11 Jan 1987 report."]' WHERE record_id IN ('NARA-JAL1628-733667-001-024');

-- UPDATE record_tldr SET bullets='["FAA pdf of news releases about JAL 1628, Alaska, incident 17 Nov 1986.","Crew described erratic lights, movement; radar showed unknown target, plus Jan 29 1987 Alaska report.","No official conclusion in the file."]' WHERE record_id IN ('NARA-JAL1628-733667-001-024');
