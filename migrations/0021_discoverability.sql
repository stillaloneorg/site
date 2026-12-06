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

-- Each browse list, filtered or not, in pages of at most 50 document ids, written by the nightly job for its snapshot.
CREATE TABLE browse_lists (
  path TEXT NOT NULL,
  filter TEXT NOT NULL,
  page INTEGER NOT NULL,
  snapshot INTEGER NOT NULL,
  documents TEXT NOT NULL,
  PRIMARY KEY (path, filter, page, snapshot)
) WITHOUT ROWID;

-- No copies indexes here: description columns belong to the sibling; task 5.3 adds indexes from measured plans.
