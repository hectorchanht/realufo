-- Disclosure Day event mode (plan §3.5/§3.6/§5.3; Hector approvals
-- 2026-12-24: US$150 /ask event budget + social emergency override).
-- Singleton state row + append-only spend/social audit ledgers.
CREATE TABLE IF NOT EXISTS event_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  level TEXT NOT NULL DEFAULT 'off',          -- off | L2 | L3
  activated_by TEXT,                          -- hector | fallback (technical-only)
  activated_at TEXT,
  expires_at TEXT,                            -- activation + 72h (social override expiry)
  banner_text TEXT,
  spend_usd REAL NOT NULL DEFAULT 0,          -- event-total /ask spend (not daily)
  alert50 INTEGER NOT NULL DEFAULT 0,
  alert80 INTEGER NOT NULL DEFAULT 0,
  alert100 INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
INSERT OR IGNORE INTO event_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS event_ask_spend (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model TEXT NOT NULL,
  neurons REAL NOT NULL,
  usd REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS event_social_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  category TEXT,
  text TEXT NOT NULL,
  source_url TEXT,
  status TEXT NOT NULL,                       -- approved | held
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS event_social_log_platform_day
  ON event_social_log (platform, status, created_at);
