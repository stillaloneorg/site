-- Checked publication copies, searchable passages and display scan fingerprints.
CREATE TABLE copies (
  document TEXT NOT NULL,
  revision INTEGER NOT NULL,
  event INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('copying', 'ready', 'failed')),
  claimed_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  "commit" TEXT,
  collection TEXT,
  country TEXT,
  language TEXT,
  english INTEGER,
  finished_at INTEGER,
  excerpt TEXT,
  contributors INTEGER,
  copied_at INTEGER,
  title TEXT,
  title_en TEXT,
  date TEXT,
  issuer TEXT,
  tags TEXT,
  PRIMARY KEY (document, revision)
);
CREATE INDEX copies_event ON copies(event);
CREATE INDEX copies_claim ON copies(claimed_at) WHERE state = 'copying';
CREATE INDEX copies_ready ON copies(finished_at, document) WHERE state = 'ready';

CREATE VIRTUAL TABLE passages USING fts5(text, document UNINDEXED, line UNINDEXED, lang UNINDEXED, tokenize = 'unicode61 remove_diacritics 2');

ALTER TABLE units ADD COLUMN scan_page_sha256 TEXT;
ALTER TABLE units ADD COLUMN scan_small_sha256 TEXT;

-- Reads that must stay small as the archive grows (docs/archive-pages-cost.md, "Reads at 128,733 pages").
CREATE INDEX units_held ON units(document) WHERE text_use = 'held';
CREATE INDEX events_kind_id ON events(kind, id);
