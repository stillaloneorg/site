CREATE TABLE english (
  id TEXT PRIMARY KEY NOT NULL,
  document TEXT NOT NULL,
  collection TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  passages TEXT,
  pages TEXT,
  source TEXT,
  translation_a INTEGER REFERENCES events(id), a_family TEXT, a_owner TEXT,
  translation_b INTEGER REFERENCES events(id), b_family TEXT,
  arbitration INTEGER REFERENCES events(id),
  ready_at INTEGER
);
CREATE INDEX english_open ON english(collection, opened_at, id) WHERE ready_at IS NULL;
CREATE INDEX english_jobs ON english(collection, opened_at, id) WHERE ready_at IS NULL AND arbitration IS NULL;
CREATE INDEX english_document ON english(document, opened_at);

CREATE TABLE flags (
  id TEXT PRIMARY KEY NOT NULL,
  round TEXT NOT NULL REFERENCES english(id),
  passage TEXT NOT NULL,
  collection TEXT NOT NULL,
  language TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'decided')),
  opened_at INTEGER NOT NULL,
  closed_at INTEGER,
  decision INTEGER REFERENCES events(id)
);
CREATE INDEX flags_open ON flags(language, opened_at, id) WHERE status = 'open';
CREATE INDEX flags_round ON flags(round, status);
CREATE UNIQUE INDEX ledger_bilingual_flag ON ledger(unit) WHERE work = 'bilingual_passage';

INSERT INTO english (id, document, collection, opened_at)
  SELECT lower(hex(randomblob(11))), u.document, u.collection, max(u.settled_at)
  FROM units u JOIN projects p ON p.id = u.collection
  WHERE p.kind = 'collection' AND coalesce(lower(p.data ->> '$.language'), '') <> 'en'
  AND coalesce(lower(p.data ->> '$.language'), '') NOT LIKE 'en-%'
    AND u.document NOT LIKE '%/d000'
    AND NOT EXISTS (SELECT 1 FROM units AS pending INDEXED BY units_document
      WHERE pending.document = u.document AND pending.settled_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM english WHERE document = u.document)
  GROUP BY u.document, u.collection;
