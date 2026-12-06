-- Record the third reading and each line or flag's third check.
-- Partial indexes find open work still waiting for that check.
ALTER TABLE units ADD COLUMN reading_c INTEGER REFERENCES events(id);
ALTER TABLE lines ADD COLUMN third INTEGER REFERENCES events(id);
ALTER TABLE flags ADD COLUMN third INTEGER REFERENCES events(id);

CREATE INDEX lines_third_waiting ON lines(collection, opened_at) WHERE status = 'open' AND third IS NULL;
CREATE INDEX flags_third_waiting ON flags(opened_at, id) WHERE status = 'open' AND third IS NULL;

-- Keep the bounded public walk and person ranking off unchecked open lines.
CREATE INDEX lines_people_collection ON lines(collection, unit) WHERE status = 'open' AND third IS NOT NULL;
