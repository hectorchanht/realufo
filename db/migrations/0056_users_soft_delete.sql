-- R3 soft delete by default (conv-575, Dawn-App-Playbook §A): users rows are
-- never hard-deleted; removal sets deleted_at and every read filters
-- `deleted_at IS NULL`. Additive, nullable column: no backfill, no rebuild.
-- (users is not read or written by any route today; visitors are anonymous.)
ALTER TABLE users ADD COLUMN deleted_at TEXT;
