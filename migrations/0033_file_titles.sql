CREATE TABLE file_titles (
  file TEXT PRIMARY KEY NOT NULL, -- files.id
  collection TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('catalogue', 'agent')),
  state TEXT CHECK (state GLOB '[A-Z][A-Z]'),
  year INTEGER
);
CREATE INDEX file_titles_state ON file_titles(collection, state, file);
CREATE INDEX file_titles_year ON file_titles(collection, year, file);
