CREATE TABLE archives (id TEXT PRIMARY KEY, label TEXT, flag TEXT, accent TEXT, count INTEGER, coord TEXT);
CREATE TABLE boards (id TEXT PRIMARY KEY, slug TEXT, name TEXT, desc TEXT, accent TEXT, icon TEXT, online INTEGER DEFAULT 0, thread_count INTEGER DEFAULT 0);
CREATE TABLE cases (slug TEXT PRIMARY KEY, name TEXT, archive TEXT, archive_label TEXT, accent TEXT, coord TEXT, lede TEXT, pull TEXT, pull_cite TEXT, status TEXT);
CREATE TABLE records (
  id TEXT PRIMARY KEY, archive TEXT REFERENCES archives(id), agency TEXT, agency_full TEXT,
  title TEXT, summary TEXT, incident_date TEXT, location TEXT, doc_date TEXT,
  kind TEXT CHECK(kind IN ('pdf','image','video')) DEFAULT 'pdf',
  redacted INTEGER DEFAULT 0, featured INTEGER DEFAULT 0, virin TEXT,
  source_url TEXT, source_site TEXT, retrieved_at TEXT, license TEXT,
  status TEXT CHECK(status IN ('pending','fetched','processed','live','failed')) DEFAULT 'live',
  checksum TEXT, created_at TEXT DEFAULT (datetime('now')), ai_moments TEXT);
CREATE INDEX idx_records_archive ON records(archive);
CREATE INDEX idx_records_kind ON records(kind);
CREATE TABLE assets (id INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT REFERENCES records(id),
  role TEXT CHECK(role IN ('thumb','full','original')), r2_key TEXT, cdn_url TEXT, mime TEXT, width INTEGER, height INTEGER, bytes INTEGER, duration REAL);
CREATE INDEX idx_assets_record ON assets(record_id);
CREATE TABLE threads (
  id TEXT PRIMARY KEY, no INTEGER, board_id TEXT REFERENCES boards(id),
  title TEXT, stance TEXT, op_body TEXT, op_handle TEXT, op_id TEXT, tags TEXT,
  votes INTEGER DEFAULT 0, reply_count INTEGER DEFAULT 0, img_count INTEGER DEFAULT 0, mins INTEGER,
  source_record_id TEXT REFERENCES records(id), case_slug TEXT REFERENCES cases(slug),
  hot INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_threads_board ON threads(board_id);
CREATE INDEX idx_threads_source ON threads(source_record_id);
CREATE INDEX idx_threads_case ON threads(case_slug);
CREATE TABLE posts (
  id TEXT PRIMARY KEY, no INTEGER, thread_id TEXT REFERENCES threads(id),
  body TEXT, handle TEXT, stance TEXT, votes INTEGER DEFAULT 0,
  source_record_id TEXT REFERENCES records(id), image_r2_key TEXT, image_kind TEXT, image_label TEXT,
  reply_to TEXT, is_op INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_posts_thread ON posts(thread_id);
CREATE TABLE comments (
  id TEXT PRIMARY KEY, no INTEGER, record_id TEXT REFERENCES records(id),
  body TEXT, handle TEXT, stance TEXT, votes INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_comments_record ON comments(record_id);
CREATE TABLE sightings (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, lat REAL, lng REAL, count INTEGER, accent TEXT, case_slug TEXT REFERENCES cases(slug));
CREATE TABLE users (id TEXT PRIMARY KEY, handle TEXT, email TEXT, google_sub TEXT, created_at TEXT DEFAULT (datetime('now')), deleted_at TEXT); -- soft delete: removal sets deleted_at, reads filter deleted_at IS NULL (0056)
CREATE TABLE votes (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT, target_type TEXT CHECK(target_type IN ('thread','post','comment')), target_id TEXT, created_at TEXT DEFAULT (datetime('now')), UNIQUE(actor_id, target_type, target_id));
CREATE TABLE stats (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT);
CREATE TABLE ticker (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, board TEXT, text TEXT, ago TEXT, sort INTEGER);
-- Moderation (0058): mod_state/mod_reason on posts/comments/threads (default
-- 'visible', reads filter it), actor_id on comments/threads; evidence tables:
CREATE TABLE mod_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_actor TEXT NOT NULL, target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','thread')), target_id TEXT NOT NULL, reason TEXT, created_at TEXT DEFAULT (datetime('now')), UNIQUE(reporter_actor, target_type, target_id));
CREATE TABLE mod_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, target_type TEXT, target_id TEXT, actor_id TEXT, action TEXT NOT NULL, reason TEXT, score INTEGER, signals TEXT, evidence TEXT, body_hash TEXT, link_hash TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE mod_actors (actor_id TEXT PRIMARY KEY, strikes INTEGER NOT NULL DEFAULT 0, severe_strikes INTEGER NOT NULL DEFAULT 0, good_count INTEGER NOT NULL DEFAULT 0, banned_until TEXT, first_seen TEXT DEFAULT (datetime('now')), last_seen TEXT DEFAULT (datetime('now')));
CREATE TABLE mod_appeals (id INTEGER PRIMARY KEY AUTOINCREMENT, target_type TEXT NOT NULL, target_id TEXT NOT NULL, actor_id TEXT, message TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT DEFAULT (datetime('now')), resolved_at TEXT);
CREATE TABLE mod_verdict_cache (body_hash TEXT PRIMARY KEY, verdict TEXT NOT NULL, reason TEXT, model TEXT, created_at TEXT DEFAULT (datetime('now')));
