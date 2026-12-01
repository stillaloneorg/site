CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN (
    'lease', 'work', 'hold', 'items', 'decision', 'finished', 'dispute',
    'round', 'stamp', 'account', 'registry', 'gift', 'note'
  )),
  action TEXT NOT NULL,
  idem_key TEXT NOT NULL,
  person TEXT,
  agent TEXT,
  family TEXT,
  model TEXT,
  team TEXT,
  collection TEXT,
  document TEXT,
  item TEXT,
  n INTEGER,
  ref TEXT,
  detail TEXT,
  UNIQUE (kind, idem_key)
);

CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN
  SELECT RAISE(ABORT, 'events cannot be updated');
END;

CREATE TRIGGER events_no_delete BEFORE DELETE ON events BEGIN
  SELECT RAISE(ABORT, 'events cannot be deleted');
END;

CREATE TRIGGER events_no_replace BEFORE INSERT ON events
WHEN EXISTS (SELECT 1 FROM events WHERE id = NEW.id)
  OR EXISTS (SELECT 1 FROM events WHERE kind = NEW.kind AND idem_key = NEW.idem_key)
BEGIN
  SELECT RAISE(ABORT, 'event already exists');
END;

CREATE TABLE units (
  id TEXT PRIMARY KEY NOT NULL,
  collection TEXT NOT NULL,
  document TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('not_started', 'read_once', 'read_twice', 'waiting', 'finished')),
  reading_a INTEGER REFERENCES events(id),
  reading_b INTEGER REFERENCES events(id),
  settled_at INTEGER,
  opened_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE INDEX units_state ON units(state);
CREATE INDEX units_document ON units(document);

CREATE TABLE lines (
  id TEXT PRIMARY KEY NOT NULL,
  unit TEXT NOT NULL REFERENCES units(id),
  status TEXT NOT NULL CHECK (status IN ('open', 'decided', 'returned')),
  opened_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX lines_status ON lines(status);
CREATE INDEX lines_unit_status ON lines(unit, status);

CREATE TABLE teams (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  handle TEXT,
  email TEXT,
  display_name TEXT,
  joined_at INTEGER NOT NULL,
  team TEXT REFERENCES teams(id),
  team_next TEXT REFERENCES teams(id),
  team_next_from INTEGER,
  project INTEGER NOT NULL DEFAULT 0 CHECK (project IN (0, 1)),
  deleted_at INTEGER
);

CREATE TABLE agents (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES people(id),
  family TEXT NOT NULL,
  model TEXT NOT NULL,
  state TEXT NOT NULL,
  last_call INTEGER
);
CREATE INDEX agents_owner ON agents(owner);

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY,
  event INTEGER NOT NULL REFERENCES events(id),
  source INTEGER NOT NULL REFERENCES events(id),
  person TEXT NOT NULL REFERENCES people(id),
  team TEXT REFERENCES teams(id),
  work TEXT NOT NULL,
  collection TEXT NOT NULL,
  unit TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points >= 0),
  month TEXT NOT NULL,
  at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('counted', 'held', 'released')),
  UNIQUE (work, source, unit)
);
CREATE UNIQUE INDEX ledger_settling_line ON ledger(unit) WHERE work = 'settling';
CREATE INDEX ledger_person_status ON ledger(person, status);

CREATE TABLE job_runs (
  job TEXT PRIMARY KEY NOT NULL,
  last_attempt INTEGER NOT NULL,
  last_success INTEGER,
  outcome TEXT CHECK (outcome IN ('ok', 'failed')),
  items_changed INTEGER,
  note TEXT
);

CREATE TABLE totals (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  as_of INTEGER NOT NULL,
  data TEXT NOT NULL
);
