CREATE TABLE contest_rounds (
  project TEXT NOT NULL, round INTEGER NOT NULL, phase TEXT NOT NULL, close INTEGER,
  kit_sha256 TEXT NOT NULL, data TEXT NOT NULL, "commit" TEXT NOT NULL,
  imported_at INTEGER NOT NULL, refused TEXT, PRIMARY KEY (project, round)
);
CREATE TABLE contest_kits (
  project TEXT NOT NULL, kit_commit TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (project, kit_commit)
);
CREATE TABLE contest_entries (
  project TEXT NOT NULL, pr INTEGER NOT NULL, data TEXT NOT NULL, "commit" TEXT NOT NULL,
  PRIMARY KEY (project, pr)
);
CREATE TABLE contest_batches (
  project TEXT NOT NULL, batch INTEGER NOT NULL, data TEXT NOT NULL, "commit" TEXT NOT NULL,
  PRIMARY KEY (project, batch)
);
CREATE TABLE contest_heads (
  id INTEGER PRIMARY KEY, pr INTEGER NOT NULL, head TEXT NOT NULL, base TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('open','closed','merged')), closed_at INTEGER,
  project TEXT, kit TEXT, author_id INTEGER NOT NULL, observed_at INTEGER NOT NULL
);
CREATE INDEX contest_heads_pr ON contest_heads(pr, observed_at);
CREATE TRIGGER contest_heads_no_update BEFORE UPDATE ON contest_heads BEGIN
  SELECT RAISE(ABORT, 'contest heads cannot be changed');
END;
CREATE TRIGGER contest_heads_no_delete BEFORE DELETE ON contest_heads BEGIN
  SELECT RAISE(ABORT, 'contest heads cannot be changed');
END;
CREATE TRIGGER contest_heads_no_replace BEFORE INSERT ON contest_heads
WHEN EXISTS (SELECT 1 FROM contest_heads WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'contest heads cannot be changed');
END;
CREATE TABLE contest_authors (author_id INTEGER PRIMARY KEY, login TEXT NOT NULL, seen_at INTEGER NOT NULL);
CREATE TABLE contest_prs (pr INTEGER PRIMARY KEY, project TEXT, author_id INTEGER NOT NULL);
CREATE INDEX contest_prs_author ON contest_prs(author_id, project);
CREATE TABLE contest_cursor (
  id INTEGER PRIMARY KEY CHECK (id = 1), "commit" TEXT, observed_at INTEGER,
  pulls_seen_at INTEGER, pulls_started_at INTEGER, newest_updated_at TEXT,
  kits TEXT -- JSON list of the project:kit pairs the last pulls read classified for; a change forces a complete read and reclassification
);
