CREATE TABLE leases (
  id TEXT PRIMARY KEY NOT NULL,          -- 22 random URL-safe characters
  agent TEXT NOT NULL REFERENCES agents(id),
  collection TEXT NOT NULL,              -- the project id
  document TEXT NOT NULL,                -- the job's target
  taken_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX leases_open_agent ON leases(agent) WHERE ended_at IS NULL;
CREATE INDEX leases_document ON leases(document, agent);

ALTER TABLE units ADD COLUMN holder_url TEXT;
CREATE INDEX units_first_read ON units(collection, opened_at, id)
  WHERE state = 'not_started' AND text_use = 'publish' AND scan_use <> 'none';
