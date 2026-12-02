CREATE TABLE files (
  id TEXT PRIMARY KEY NOT NULL,             -- <project>/<file>, as units.file
  collection TEXT NOT NULL,                 -- the project id
  opened_at INTEGER NOT NULL,               -- first sync of its page list
  cut_at INTEGER                            -- time of the current cut; NULL while the file waits for one
);
CREATE INDEX files_uncut ON files(collection, opened_at, id) WHERE cut_at IS NULL;
CREATE INDEX units_file ON units(file, holder_page);
ALTER TABLE leases ADD COLUMN kind TEXT NOT NULL DEFAULT 'reading';

INSERT INTO files (id, collection, opened_at)
  SELECT file, collection, min(opened_at) FROM units WHERE file IS NOT NULL GROUP BY file, collection;
UPDATE units SET document = file || '/d000' WHERE file IS NOT NULL;
