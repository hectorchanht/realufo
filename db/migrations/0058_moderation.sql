-- AI moderation (Hector 2026-12-24): the judge decides on evidence of real bad
-- behaviour only — report count NEVER blocks anyone. Held/removed rows stay in
-- place (evidence + appeal), reads filter mod_state='visible'. Criteria and
-- thresholds: dawn-ai internal/realufo/moderation-policy.md; judge: worker/lib/moderation.ts.
ALTER TABLE posts ADD COLUMN mod_state TEXT NOT NULL DEFAULT 'visible';
ALTER TABLE posts ADD COLUMN mod_reason TEXT;
ALTER TABLE comments ADD COLUMN mod_state TEXT NOT NULL DEFAULT 'visible';
ALTER TABLE comments ADD COLUMN mod_reason TEXT;
ALTER TABLE comments ADD COLUMN actor_id TEXT;
ALTER TABLE threads ADD COLUMN mod_state TEXT NOT NULL DEFAULT 'visible';
ALTER TABLE threads ADD COLUMN mod_reason TEXT;
ALTER TABLE threads ADD COLUMN actor_id TEXT;
CREATE INDEX idx_posts_mod ON posts(mod_state, created_at);
CREATE INDEX idx_comments_mod ON comments(mod_state, created_at);
CREATE INDEX idx_threads_mod ON threads(mod_state, created_at);
CREATE INDEX idx_posts_actor_time ON posts(actor_id, created_at);
CREATE INDEX idx_comments_actor_time ON comments(actor_id, created_at);
CREATE INDEX idx_threads_actor_time ON threads(actor_id, created_at);

-- One report per reporter per target. A report is a signal to re-judge the
-- content on its own evidence; the count is displayed to admins, never scored.
CREATE TABLE mod_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_actor TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','thread')),
  target_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(reporter_actor, target_type, target_id)
);
CREATE INDEX idx_mod_reports_target ON mod_reports(target_type, target_id);

-- Append-only evidence log: every judgement (allow included), report re-judge,
-- appeal, and admin action. body_hash/link_hash power duplicate and
-- coordinated-burst detection without storing a second copy of the text.
CREATE TABLE mod_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT CHECK(target_type IN ('post','comment','thread')),
  target_id TEXT,
  actor_id TEXT,
  action TEXT NOT NULL,
  reason TEXT,
  score INTEGER,
  signals TEXT,
  evidence TEXT,
  body_hash TEXT,
  link_hash TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_mod_actions_target ON mod_actions(target_type, target_id, created_at);
CREATE INDEX idx_mod_actions_body ON mod_actions(body_hash, created_at);
CREATE INDEX idx_mod_actions_link ON mod_actions(link_hash, created_at);
CREATE INDEX idx_mod_actions_action_time ON mod_actions(action, created_at);

-- Per-actor standing. good_count = visible writes; strikes = removed writes;
-- severe_strikes = removed for severe behaviour (threats/doxxing/...). Bans
-- come only from repeat severe strikes (or an admin), never from reports.
CREATE TABLE mod_actors (
  actor_id TEXT PRIMARY KEY,
  strikes INTEGER NOT NULL DEFAULT 0,
  severe_strikes INTEGER NOT NULL DEFAULT 0,
  good_count INTEGER NOT NULL DEFAULT 0,
  banned_until TEXT,
  first_seen TEXT DEFAULT (datetime('now')),
  last_seen TEXT DEFAULT (datetime('now'))
);

CREATE TABLE mod_appeals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','thread')),
  target_id TEXT NOT NULL,
  actor_id TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','restored','upheld')),
  created_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT
);
CREATE INDEX idx_mod_appeals_open ON mod_appeals(status, created_at);

-- AI classification cache keyed by normalized-body hash: a flood repeating one
-- body costs one model call, then every copy is a cache hit.
CREATE TABLE mod_verdict_cache (
  body_hash TEXT PRIMARY KEY,
  verdict TEXT NOT NULL CHECK(verdict IN ('allow','hold','remove')),
  reason TEXT,
  model TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
