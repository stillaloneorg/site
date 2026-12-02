ALTER TABLE units ADD COLUMN a_family TEXT;   -- family of the reading in reading_a
ALTER TABLE units ADD COLUMN a_pair TEXT;     -- json_array(model, effort) of that reading; NULL when effort was not recorded
ALTER TABLE units ADD COLUMN a_at INTEGER;    -- time of that reading (E2 at)
ALTER TABLE units ADD COLUMN b_family TEXT;   -- family of the reading in reading_b
ALTER TABLE units ADD COLUMN b_wait INTEGER;  -- seconds from a_at to the reading in reading_b
ALTER TABLE lines ADD COLUMN collection TEXT;
ALTER TABLE lines ADD COLUMN comparison INTEGER; -- id of the E4 `compared` event that opened the item
ALTER TABLE lines ADD COLUMN a_start INTEGER; -- UTF-8 byte offsets into A's raw text
ALTER TABLE lines ADD COLUMN a_end INTEGER;
ALTER TABLE lines ADD COLUMN b_start INTEGER; -- UTF-8 byte offsets into B's raw text
ALTER TABLE lines ADD COLUMN b_end INTEGER;

CREATE INDEX units_second_pair ON units(collection, a_pair, a_at, id) WHERE state = 'read_once';
CREATE INDEX units_second_family ON units(collection, a_family, a_at, id) WHERE state = 'read_once';
CREATE INDEX lines_open_collection ON lines(collection, unit) WHERE status = 'open';

-- The backfill, repeatable: it fills only empty columns.
UPDATE units SET a_family = e.family, a_at = e.at FROM events e
  WHERE e.id = units.reading_a AND units.a_family IS NULL;
UPDATE units SET b_family = e.family, b_wait = e.at - units.a_at FROM events e
  WHERE e.id = units.reading_b AND units.b_family IS NULL;
UPDATE lines SET collection = u.collection FROM units u
  WHERE u.id = lines.unit AND lines.collection IS NULL;
