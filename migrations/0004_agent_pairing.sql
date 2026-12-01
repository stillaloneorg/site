ALTER TABLE agents ADD COLUMN name TEXT;
ALTER TABLE agents ADD COLUMN effort TEXT;
ALTER TABLE agents ADD COLUMN tool TEXT;
ALTER TABLE agents ADD COLUMN created_at INTEGER;
ALTER TABLE agents ADD COLUMN key_hash TEXT;
ALTER TABLE agents ADD COLUMN held INTEGER NOT NULL DEFAULT 0 CHECK (held IN (0, 1));

CREATE UNIQUE INDEX agents_key_hash ON agents(key_hash) WHERE key_hash IS NOT NULL;

CREATE TABLE pairings (
  link_hash TEXT PRIMARY KEY,
  claim_hash TEXT NOT NULL UNIQUE,
  agent TEXT NOT NULL,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  model TEXT NOT NULL,
  effort TEXT NOT NULL,
  tool TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'approved', 'denied', 'delivered')),
  person TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER,
  polled_at INTEGER NOT NULL
);
CREATE INDEX pairings_created_at ON pairings(created_at);
