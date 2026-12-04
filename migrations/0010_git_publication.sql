CREATE TABLE publications (
  document TEXT NOT NULL,
  revision INTEGER NOT NULL,
  file TEXT NOT NULL,
  repository TEXT NOT NULL,
  branch TEXT,                      -- NULL only for a row failed before rendering
  files TEXT,                       -- JSON {path: {"blob": Git blob id, "sha256": SHA-256 of the bytes}} of the candidate; NULL as branch
  state TEXT NOT NULL CHECK (state IN ('opening', 'open', 'merged', 'closed', 'withdrawn', 'changed', 'failed')),
  reason TEXT,                      -- D-6: ineligible, landed, evidence, path, url, github
  pr INTEGER,
  head TEXT,
  landed TEXT,
  opened_at INTEGER NOT NULL,
  checked_at INTEGER,
  PRIMARY KEY (document, revision),
  CHECK (state = 'failed' OR (branch IS NOT NULL AND files IS NOT NULL))
);
CREATE INDEX publications_live ON publications(checked_at) WHERE state IN ('opening', 'open');
CREATE UNIQUE INDEX publications_file ON publications(file) WHERE state IN ('opening', 'open');
CREATE INDEX units_publish ON units(document) WHERE settled_at IS NOT NULL AND state <> 'finished';
