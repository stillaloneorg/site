-- Running page counts by document for the minute totals and the collection figures (add-running-totals D1, D3).
-- `held` counts the held pages; every other count leaves them out. `pages_to_read` is `pages - read_twice`, and
-- `unread` is what pages_unread counts: pages waiting for a reading whose scan is not `none`. A document with no
-- page has no row; a row whose counts are all 0 fails the comparison (docs/d1-size-and-cost.md).
CREATE TABLE document_totals (
  collection TEXT NOT NULL,
  document TEXT NOT NULL,
  pages INTEGER NOT NULL,
  held INTEGER NOT NULL,
  read_once INTEGER NOT NULL,
  read_twice INTEGER NOT NULL,
  finished INTEGER NOT NULL,
  settled INTEGER NOT NULL,
  unread INTEGER NOT NULL,
  shown INTEGER NOT NULL,
  PRIMARY KEY (collection, document)
) WITHOUT ROWID;

CREATE TRIGGER document_totals_added AFTER INSERT ON units
BEGIN
  INSERT INTO document_totals (collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown)
  VALUES (NEW.collection, NEW.document, NEW.text_use <> 'held', NEW.text_use = 'held',
    NEW.text_use <> 'held' AND NEW.state <> 'not_started',
    NEW.text_use <> 'held' AND NEW.state IN ('read_twice', 'waiting', 'finished'),
    NEW.text_use <> 'held' AND NEW.state = 'finished',
    NEW.text_use <> 'held' AND NEW.settled_at IS NOT NULL,
    NEW.text_use <> 'held' AND NEW.state IN ('not_started', 'read_once') AND NEW.scan_use <> 'none',
    NEW.text_use <> 'held' AND NEW.scan_use = 'shown')
  ON CONFLICT (collection, document) DO UPDATE SET pages = pages + excluded.pages, held = held + excluded.held,
    read_once = read_once + excluded.read_once, read_twice = read_twice + excluded.read_twice,
    finished = finished + excluded.finished, settled = settled + excluded.settled,
    unread = unread + excluded.unread, shown = shown + excluded.shown;
END;

-- The old page comes off and the new one goes on, so a cut, a recut, a hold and a correction by hand all count.
-- A document left with no page loses its row.
CREATE TRIGGER document_totals_changed AFTER UPDATE OF collection, document, state, settled_at, text_use, scan_use ON units
BEGIN
  INSERT INTO document_totals (collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown)
  VALUES (OLD.collection, OLD.document, -(OLD.text_use <> 'held'), -(OLD.text_use = 'held'),
    -(OLD.text_use <> 'held' AND OLD.state <> 'not_started'),
    -(OLD.text_use <> 'held' AND OLD.state IN ('read_twice', 'waiting', 'finished')),
    -(OLD.text_use <> 'held' AND OLD.state = 'finished'),
    -(OLD.text_use <> 'held' AND OLD.settled_at IS NOT NULL),
    -(OLD.text_use <> 'held' AND OLD.state IN ('not_started', 'read_once') AND OLD.scan_use <> 'none'),
    -(OLD.text_use <> 'held' AND OLD.scan_use = 'shown')),
  (NEW.collection, NEW.document, NEW.text_use <> 'held', NEW.text_use = 'held',
    NEW.text_use <> 'held' AND NEW.state <> 'not_started',
    NEW.text_use <> 'held' AND NEW.state IN ('read_twice', 'waiting', 'finished'),
    NEW.text_use <> 'held' AND NEW.state = 'finished',
    NEW.text_use <> 'held' AND NEW.settled_at IS NOT NULL,
    NEW.text_use <> 'held' AND NEW.state IN ('not_started', 'read_once') AND NEW.scan_use <> 'none',
    NEW.text_use <> 'held' AND NEW.scan_use = 'shown')
  ON CONFLICT (collection, document) DO UPDATE SET pages = pages + excluded.pages, held = held + excluded.held,
    read_once = read_once + excluded.read_once, read_twice = read_twice + excluded.read_twice,
    finished = finished + excluded.finished, settled = settled + excluded.settled,
    unread = unread + excluded.unread, shown = shown + excluded.shown;
  DELETE FROM document_totals WHERE collection = OLD.collection AND document = OLD.document AND pages = 0 AND held = 0;
END;

-- The fill, and the rebuild: this file runs as one batch, so the delete and the fill are atomic (D6).
-- Run them by hand only as one atomic batch, never statement by statement (docs/d1-size-and-cost.md).
DELETE FROM document_totals;
INSERT OR REPLACE INTO document_totals (collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown)
SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held'), count(*) FILTER (WHERE text_use = 'held'),
  count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started'),
  count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')),
  count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished'),
  count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL),
  count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none'),
  count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown')
FROM units GROUP BY collection, document;
