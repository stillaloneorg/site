-- Lines opened together tie on opened_at, so the third-reading offer sorted and checked all of them. With id in the
-- index it stops at the first. Workers name lines_third_waiting (INDEXED BY), so the name stays.
DROP INDEX lines_third_waiting;
CREATE INDEX lines_third_waiting ON lines(collection, opened_at, id) WHERE status = 'open' AND third IS NULL;

-- Home and Take part read each open collection's first opening. This holds only the opening events; building it reads
-- events once.
CREATE INDEX events_registry_open ON events(collection, id) WHERE kind = 'registry' AND action = 'open';
