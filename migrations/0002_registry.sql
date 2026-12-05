CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('collection', 'checking', 'contest')),
  state TEXT NOT NULL CHECK (state IN ('draft', 'approved', 'open', 'paused')),
  data TEXT NOT NULL,
  "commit" TEXT NOT NULL,
  changed_at INTEGER NOT NULL
);

CREATE TABLE registry_files (
  path TEXT PRIMARY KEY NOT NULL,
  blob TEXT NOT NULL,
  "commit" TEXT NOT NULL
);

CREATE TABLE registry_cursor (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  "commit" TEXT,
  synced_at INTEGER
);
INSERT INTO registry_cursor (id) VALUES (1);

ALTER TABLE units ADD COLUMN file TEXT;
ALTER TABLE units ADD COLUMN holder_page INTEGER
  CHECK (holder_page IS NULL OR (typeof(holder_page) = 'integer' AND holder_page > 0));
ALTER TABLE units ADD COLUMN scan_sha256 TEXT
  CHECK (scan_sha256 IS NULL OR (length(scan_sha256) = 64 AND scan_sha256 NOT GLOB '*[^0-9a-f]*'));
ALTER TABLE units ADD COLUMN scan_use TEXT NOT NULL DEFAULT 'none'
  CHECK (scan_use IN ('shown', 'holder_link', 'none'));
ALTER TABLE units ADD COLUMN text_use TEXT NOT NULL DEFAULT 'publish'
  CHECK (text_use IN ('publish', 'held'));
