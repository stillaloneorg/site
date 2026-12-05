CREATE TABLE browse_pages (
  path TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('hub', 'country', 'state', 'year', 'decade', 'conclusion', 'case')),
  value TEXT NOT NULL,
  parent TEXT,
  documents INTEGER NOT NULL,
  indexable INTEGER NOT NULL CHECK (indexable IN (0, 1)),
  header TEXT NOT NULL,
  members TEXT NOT NULL,
  lastmod INTEGER NOT NULL,
  snapshot INTEGER NOT NULL
);

-- No copies indexes here: description columns belong to the sibling; task 5.3 adds indexes from measured plans.
