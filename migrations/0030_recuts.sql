-- One row per document a reader returned with 'boundary', until the file's next cut (fix-recut-only-the-document,
-- Fred RC1a). Only that document leaves the queue: files.cut_at stays, and NULL there still means a file never cut
-- or one that gained pages. Files already at NULL stay as they are. Units is untouched, so its triggers stay quiet.
CREATE TABLE recuts (
  document TEXT PRIMARY KEY NOT NULL,       -- units.document
  file TEXT NOT NULL,                       -- files.id
  event INTEGER NOT NULL                    -- the 'returned' event; a cut taken after it answers it
);
CREATE INDEX recuts_file ON recuts(file);
