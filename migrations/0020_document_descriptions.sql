-- Published descriptions are derived from Git, like the rest of each copy.
ALTER TABLE copies RENAME COLUMN title_en TO printed_title;
ALTER TABLE copies ADD COLUMN summary TEXT;
ALTER TABLE copies ADD COLUMN summary_source TEXT CHECK (summary_source IN ('r1', 'r2', 'facts'));
ALTER TABLE copies ADD COLUMN facts_sentence TEXT;
ALTER TABLE copies ADD COLUMN summary_reported_at INTEGER;
ALTER TABLE copies ADD COLUMN doc_type TEXT;
ALTER TABLE copies ADD COLUMN event_date TEXT;
ALTER TABLE copies ADD COLUMN place TEXT;
ALTER TABLE copies ADD COLUMN region TEXT;
ALTER TABLE copies ADD COLUMN sighting_country TEXT;
ALTER TABLE copies ADD COLUMN named_case TEXT;
ALTER TABLE copies ADD COLUMN sightings TEXT;
ALTER TABLE copies ADD COLUMN sightings_count INTEGER;
ALTER TABLE copies ADD COLUMN conclusion TEXT;
ALTER TABLE copies ADD COLUMN conclusion_words TEXT;

-- Pending checks are desk state and must survive an export and restore.
CREATE TABLE description_checks (
  document TEXT PRIMARY KEY,
  collection TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  pins TEXT NOT NULL,
  a_event INTEGER NOT NULL,
  b_event INTEGER NOT NULL,
  "check" INTEGER,
  ready_at INTEGER
);
CREATE INDEX description_checks_waiting ON description_checks (opened_at, document) WHERE ready_at IS NULL;
