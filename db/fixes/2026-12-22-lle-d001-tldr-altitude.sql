-- The TL;DR regenerated after 2026-12-22-wargov-rewritten-summaries.sql said "300-ft object". The
-- transcript says the object was flying "approximately 300 feet up off the ground": an altitude, not
-- a size. Restore the bullet that was live before the regeneration; the other two are unchanged.
-- Applied by .github/workflows/db-fixes.yml when this file reaches main.
-- Revert: add a new fix file with the commented UPDATE at the bottom.

UPDATE record_tldr SET bullets='["Transcript, Local Law Enforcement, Oct 2023, Colorado.","Officer describes video-recorded object 300 ft aloft, stationary 15 min, no radar detection.","No official conclusion in the file"]' WHERE record_id IN ('LLE-UAP-D001');

-- UPDATE record_tldr SET bullets='["Transcript, Local Law Enforcement, Oct 2023, Colorado.","Officer notes 300-ft object, stationary 15 min westbound near mile marker (b)(7)(A)/(C), no radar.","No official conclusion in the file"]' WHERE record_id IN ('LLE-UAP-D001');
