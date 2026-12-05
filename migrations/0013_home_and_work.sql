-- Published collection counts and hourly ledger checkpoints for Home and Work.
CREATE TABLE collection_totals (
  collection TEXT PRIMARY KEY,
  as_of INTEGER NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE hours (
  hour INTEGER PRIMARY KEY,
  pages INTEGER NOT NULL DEFAULT 0,
  decisions INTEGER NOT NULL DEFAULT 0,
  lines_waiting INTEGER,
  agents_24h INTEGER,
  snap_at INTEGER,
  ledger_id INTEGER NOT NULL
);

CREATE INDEX events_page_readings ON events(id) WHERE kind = 'work' AND action = 'reading';
