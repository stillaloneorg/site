-- Team membership, founders, invitations and requests to join.
ALTER TABLE teams ADD COLUMN name_key TEXT;
ALTER TABLE teams ADD COLUMN description TEXT;
ALTER TABLE teams ADD COLUMN founder TEXT;
ALTER TABLE teams ADD COLUMN open INTEGER NOT NULL DEFAULT 0 CHECK (open IN (0, 1));
ALTER TABLE teams ADD COLUMN invite TEXT;
ALTER TABLE teams ADD COLUMN created_at INTEGER;
ALTER TABLE teams ADD COLUMN closed_at INTEGER;
CREATE UNIQUE INDEX teams_name_key ON teams(name_key) WHERE name_key IS NOT NULL;
CREATE UNIQUE INDEX teams_invite ON teams(invite) WHERE invite IS NOT NULL;

ALTER TABLE people ADD COLUMN team_since INTEGER;
ALTER TABLE people ADD COLUMN left_team TEXT REFERENCES teams(id);
ALTER TABLE people ADD COLUMN left_at INTEGER;
-- Partial: most people have no team, and a full index looks unselective to the planner after ANALYZE.
CREATE INDEX people_team ON people(team) WHERE team IS NOT NULL;
CREATE INDEX people_team_next ON people(team_next) WHERE team_next IS NOT NULL;

CREATE TABLE team_requests (
  person TEXT NOT NULL REFERENCES people(id),
  team TEXT NOT NULL REFERENCES teams(id),
  asked_at INTEGER NOT NULL,
  answer TEXT CHECK (answer IN ('accepted', 'declined', 'closed', 'opened')),
  answered_at INTEGER,
  PRIMARY KEY (person, team)
);
CREATE INDEX team_requests_waiting ON team_requests(team, asked_at) WHERE answer IS NULL;
