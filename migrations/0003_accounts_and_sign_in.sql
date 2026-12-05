ALTER TABLE people ADD COLUMN github_id INTEGER;
ALTER TABLE people ADD COLUMN terms_version TEXT;
ALTER TABLE people ADD COLUMN terms_accepted_at INTEGER;

CREATE UNIQUE INDEX people_email ON people(email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX people_github_id ON people(github_id) WHERE github_id IS NOT NULL;

CREATE TABLE handles (
  handle TEXT PRIMARY KEY NOT NULL
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY NOT NULL,
  person TEXT NOT NULL,
  device TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX sessions_person ON sessions(person);

CREATE TABLE sign_in_links (
  token_hash TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  next TEXT,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX sign_in_links_email ON sign_in_links(email);

CREATE TABLE pending_sign_ups (
  id_hash TEXT PRIMARY KEY NOT NULL,
  person TEXT NOT NULL,
  email TEXT NOT NULL,
  github_id INTEGER,
  next TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX pending_sign_ups_person ON pending_sign_ups(person);
