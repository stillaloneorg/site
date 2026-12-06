-- Verified archive withdrawals; the archive commit is the record of the change.
CREATE TABLE withdrawals (
  document TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 2),
  scope TEXT NOT NULL CHECK (scope IN ('document', 'pages')),
  pages TEXT NOT NULL,              -- JSON list of page ids, including every page for a whole document
  date TEXT NOT NULL,               -- the mark's UTC day as the archive holds it (the day prepare ran)
  at INTEGER NOT NULL,              -- archive merge time
  "commit" TEXT NOT NULL,
  pr INTEGER NOT NULL,
  files TEXT NOT NULL,              -- JSON {path: {blob, sha256}} of surviving files; {} for a whole document
  file_yaml_sha256 TEXT NOT NULL,
  applied_at INTEGER,               -- set after the copy job applies the withdrawal
  PRIMARY KEY (document, revision)
);

CREATE TABLE deletion_links (
  token_hash TEXT PRIMARY KEY,
  person TEXT NOT NULL REFERENCES people(id),
  email TEXT,                      -- NULL once used and the account deleted
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX deletion_links_person ON deletion_links(person);
CREATE INDEX deletion_links_created_at ON deletion_links(created_at);

CREATE TABLE account_exports (
  person TEXT PRIMARY KEY REFERENCES people(id),
  state TEXT NOT NULL CHECK (state IN ('requested', 'preparing', 'ready', 'failed', 'expired')),
  requested_at INTEGER NOT NULL,
  claimed_at INTEGER,
  ready_at INTEGER,
  object TEXT,                     -- private R2 key; kept on account deletion until the export job deletes it
  bytes INTEGER,
  documents TEXT,                  -- JSON list of included document ids
  rights TEXT                      -- JSON held page ids and latest withdrawal revisions at claim time
);
CREATE INDEX account_exports_state ON account_exports(state);

CREATE INDEX events_person ON events(person, id);
