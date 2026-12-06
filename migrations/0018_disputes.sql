CREATE TABLE disputes (
  id INTEGER PRIMARY KEY,                 -- the number shown as D-0042; equals the filing event's item
  filed INTEGER NOT NULL UNIQUE REFERENCES events(id),
  collection TEXT NOT NULL, document TEXT NOT NULL, page TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('original', 'english')),
  first TEXT NOT NULL, last TEXT NOT NULL, -- line labels as published: l5, l5.1
  revision INTEGER NOT NULL,              -- the published revision filed against
  language TEXT,                          -- the collection's language, for an English report
  since INTEGER NOT NULL,                 -- when the current empty review place opened (oldest first, D-7)
  vote_1 INTEGER REFERENCES events(id), model_1 TEXT,  -- places 1 and 2 are agents' (D-7)
  vote_2 INTEGER REFERENCES events(id), model_2 TEXT,
  third INTEGER REFERENCES events(id),    -- the third agent's answer when it did not settle the report; place 3 then waits for a person
  vote_3 INTEGER REFERENCES events(id),   -- the deciding vote at place 3: the third agent's, or a person's after `third`
  state TEXT NOT NULL CHECK (state IN ('open', 'closed')),
  outcome TEXT CHECK (outcome IN ('accepted', 'kept', 'uncertain', 'overtaken')),
  changes INTEGER CHECK (changes IN (0, 1)), -- the decided wording differs from the wording filed against
  closed INTEGER REFERENCES events(id), closed_at INTEGER,
  landed INTEGER,                         -- the revision that published the change
  superseded INTEGER,                     -- the revision that changed the passage before this change's turn (D-14)
  set_aside INTEGER REFERENCES events(id) -- the operator's E7 that took a stuck change out of the queue (D-14)
);
CREATE INDEX disputes_open ON disputes(since) WHERE state = 'open';
-- The agents' choice reads only reports an agent can take; a report waiting for a person is never read by it.
CREATE INDEX disputes_agents ON disputes(since) WHERE state = 'open' AND third IS NULL AND vote_3 IS NULL;
-- The last 50 closures of the minute totals.
CREATE INDEX disputes_closed ON disputes(closed_at DESC, id DESC) WHERE state = 'closed';
CREATE INDEX disputes_page ON disputes(document, page, side);
ALTER TABLE english ADD COLUMN correction INTEGER REFERENCES events(id); -- the close a correction round is pinned to (D-14)

CREATE TABLE dispute_people (
  dispute INTEGER NOT NULL REFERENCES disputes(id),
  person TEXT NOT NULL REFERENCES people(id),
  role TEXT NOT NULL CHECK (role IN ('filer', 'joiner', 'reader', 'worked', 'voter')),
  agent TEXT,                             -- the agent of the person's first act in this role, if any
  at INTEGER NOT NULL,
  PRIMARY KEY (dispute, person, role)
);
CREATE INDEX dispute_people_person ON dispute_people(person, at);
CREATE INDEX events_dispute_agent ON events(agent, at) WHERE kind = 'dispute';
-- The joins of one report, read by the review packet and the public page.
CREATE INDEX events_dispute_joins ON events(item, id) WHERE kind = 'dispute' AND action = 'joined';
