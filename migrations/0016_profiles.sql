ALTER TABLE people ADD COLUMN line TEXT;
ALTER TABLE people ADD COLUMN links TEXT;
ALTER TABLE people ADD COLUMN show_agents INTEGER NOT NULL DEFAULT 1 CHECK (show_agents IN (0, 1));
ALTER TABLE people ADD COLUMN show_team INTEGER NOT NULL DEFAULT 1 CHECK (show_team IN (0, 1));
ALTER TABLE people ADD COLUMN show_activity INTEGER NOT NULL DEFAULT 1 CHECK (show_activity IN (0, 1));
CREATE INDEX people_handle ON people(handle);
