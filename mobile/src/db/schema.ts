/**
 * SQLite DDL matching `docs/architecture.md` Section 6 + Weeks 6-8 Downloader state:
 * v1: sessions, messages, mistakes, flashcards (SM-2), reports
 * v2: model_downloads (resumable GGUF pack state + SHA-256 verification), app_settings
 */
export const SCHEMA_VERSION = 2;

export const CREATE_TABLES_V1_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scenario_id TEXT NOT NULL,
  level TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER,
  error_type TEXT NOT NULL,
  original TEXT NOT NULL,
  corrected TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_mistakes_error_type ON mistakes(error_type);

CREATE TABLE IF NOT EXISTS flashcards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL CHECK (source_type IN ('mistake', 'word')),
  source_id TEXT NOT NULL UNIQUE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  hint_km TEXT NOT NULL DEFAULT '',
  error_type TEXT,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_flashcards_next_review ON flashcards(next_review_at);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mistake_id INTEGER,
  original TEXT NOT NULL,
  corrected TEXT NOT NULL,
  error_type TEXT NOT NULL,
  user_note TEXT NOT NULL DEFAULT '',
  exported INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (mistake_id) REFERENCES mistakes(id) ON DELETE SET NULL
);
`;

export const MIGRATE_V2_SQL = `
CREATE TABLE IF NOT EXISTS model_downloads (
  pack_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL CHECK (tier IN ('lite', 'standard')),
  filename TEXT NOT NULL,
  url TEXT NOT NULL,
  expected_bytes INTEGER NOT NULL,
  expected_sha256 TEXT NOT NULL,
  downloaded_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_downloaded'
    CHECK (status IN ('not_downloaded', 'downloading', 'paused', 'verifying', 'ready', 'corrupt', 'error')),
  resume_data_json TEXT,
  local_uri TEXT,
  verified_sha256 TEXT,
  last_error TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export const CREATE_TABLES_SQL = `${CREATE_TABLES_V1_SQL}\n${MIGRATE_V2_SQL}`;
