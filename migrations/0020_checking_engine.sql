CREATE TABLE science_batches (
  project TEXT NOT NULL,
  batch TEXT NOT NULL,
  path TEXT NOT NULL CHECK (path IN ('text', 'signal')),
  blob TEXT NOT NULL,
  method TEXT NOT NULL CHECK (json_valid(method)),
  accepted_at INTEGER NOT NULL,
  branch TEXT,
  files TEXT CHECK (files IS NULL OR json_valid(files)),
  pr INTEGER,
  head TEXT,
  pub_state TEXT,
  opened_at INTEGER,
  checked_at INTEGER,
  published_at INTEGER,
  PRIMARY KEY (project, batch)
);

CREATE TABLE science_parents (
  project TEXT NOT NULL,
  batch TEXT NOT NULL,
  parent TEXT NOT NULL,
  ref TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('searched', 'incomplete')),
  units INTEGER NOT NULL CHECK (units >= 0),
  usable INTEGER CHECK (usable IS NULL OR usable >= 0),
  total INTEGER CHECK (total IS NULL OR total >= 0),
  unit TEXT NOT NULL,
  domain TEXT NOT NULL,
  PRIMARY KEY (project, batch, parent),
  FOREIGN KEY (project, batch) REFERENCES science_batches(project, batch),
  CHECK (usable IS NULL OR total IS NULL OR usable <= total)
);

CREATE TABLE science_items (
  project TEXT NOT NULL,
  id TEXT NOT NULL,
  batch TEXT NOT NULL,
  parent TEXT NOT NULL,
  path TEXT NOT NULL CHECK (path IN ('text', 'signal')),
  packet TEXT NOT NULL CHECK (json_valid(packet)),
  audit INTEGER NOT NULL CHECK (audit IN (0, 1)),
  opened_at INTEGER NOT NULL,
  a_event INTEGER REFERENCES events(id),
  a_owner TEXT,
  a_family TEXT,
  a_model TEXT,
  a_class TEXT,
  b_event INTEGER REFERENCES events(id),
  b_owner TEXT,
  b_family TEXT,
  b_model TEXT,
  b_class TEXT,
  c_event INTEGER REFERENCES events(id),
  c_owner TEXT,
  c_family TEXT,
  c_model TEXT,
  c_class TEXT,
  d_event INTEGER REFERENCES events(id),
  d_owner TEXT,
  d_family TEXT,
  d_model TEXT,
  d_class TEXT,
  state TEXT NOT NULL DEFAULT 'a' CHECK (state IN ('a', 'b', 'c', 'd', 'person', 'closed')),
  person_label TEXT CHECK (person_label IN ('different', 'cannot_tell', 'audit_differs', 'lead_unconfirmed')),
  final TEXT,
  lead INTEGER NOT NULL DEFAULT 0 CHECK (lead IN (0, 1)),
  closed_event INTEGER REFERENCES events(id),
  closed_at INTEGER,
  PRIMARY KEY (project, id),
  FOREIGN KEY (project, batch, parent) REFERENCES science_parents(project, batch, parent),
  CHECK (path = 'text' OR audit = 0),
  CHECK (state <> 'person' OR person_label IS NOT NULL)
);
CREATE INDEX science_items_a ON science_items(opened_at, id) WHERE state = 'a';
CREATE INDEX science_items_b ON science_items(opened_at, id) WHERE state = 'b';
CREATE INDEX science_items_c ON science_items(b_event, id) WHERE state = 'c';
CREATE INDEX science_items_d ON science_items(c_event, id) WHERE state = 'd';
CREATE INDEX science_items_person ON science_items(opened_at, id) WHERE state = 'person';
-- A named-project ask seeks its own project's waiting items (review F1).
CREATE INDEX science_items_a_project ON science_items(project, opened_at, id) WHERE state = 'a';
CREATE INDEX science_items_b_project ON science_items(project, opened_at, id) WHERE state = 'b';
CREATE INDEX science_items_c_project ON science_items(project, b_event, id) WHERE state = 'c';
CREATE INDEX science_items_d_project ON science_items(project, c_event, id) WHERE state = 'd';
CREATE INDEX science_items_parent ON science_items(project, parent, batch);
-- The publication job finds a batch's open or unfinished items by seeks (review F3).
CREATE INDEX science_items_batch ON science_items(project, batch, state, final);
