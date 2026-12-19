-- Browse needs the first opening across both cut and uncut files.
CREATE INDEX files_opened ON files(collection, opened_at);
CREATE INDEX files_collection_id ON files(collection, id);

-- Keep the equality keys even in these partial indexes. With at alone,
-- local D1 prefers events_kind_id and reads the history of each kind.
CREATE INDEX events_registry_refused_at ON events(action, at) WHERE kind = 'registry' AND action = 'refused';
CREATE INDEX events_finished_at ON events(kind, at) WHERE kind = 'finished';
