-- Running page and document counts by collection for the minute totals and the collection figures
-- (keep-collection-totals-incrementally, Part A). Three triggers on document_totals add each document's
-- contribution, take it off, or apply its difference, in the transaction that changes the pages: units ->
-- document_totals (0027) -> collection_counts. A known document has pages, no held page and an id that does not end
-- in /d000; it is finished, with all its pages, when every page is finished. A transient empty document gives
-- nothing. A row whose counts are all 0 counts as absent (docs/d1-size-and-cost.md, "Collection counts").
CREATE TABLE collection_counts (
  collection TEXT PRIMARY KEY NOT NULL,
  pages INTEGER NOT NULL,
  held INTEGER NOT NULL,
  read_once INTEGER NOT NULL,
  read_twice INTEGER NOT NULL,
  settled INTEGER NOT NULL,
  unread INTEGER NOT NULL,
  shown INTEGER NOT NULL,
  documents_known INTEGER NOT NULL,
  documents_finished INTEGER NOT NULL,
  pages_finished INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TRIGGER collection_counts_added AFTER INSERT ON document_totals
BEGIN
  INSERT INTO collection_counts (collection, pages, held, read_once, read_twice, settled, unread, shown,
    documents_known, documents_finished, pages_finished)
  VALUES (NEW.collection, NEW.pages, NEW.held, NEW.read_once, NEW.read_twice, NEW.settled, NEW.unread, NEW.shown,
    NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000',
    NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000' AND NEW.finished = NEW.pages,
    CASE WHEN NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000' AND NEW.finished = NEW.pages THEN NEW.pages ELSE 0 END)
  ON CONFLICT (collection) DO UPDATE SET pages = pages + excluded.pages, held = held + excluded.held,
    read_once = read_once + excluded.read_once, read_twice = read_twice + excluded.read_twice,
    settled = settled + excluded.settled, unread = unread + excluded.unread, shown = shown + excluded.shown,
    documents_known = documents_known + excluded.documents_known,
    documents_finished = documents_finished + excluded.documents_finished,
    pages_finished = pages_finished + excluded.pages_finished;
END;

CREATE TRIGGER collection_counts_removed AFTER DELETE ON document_totals
BEGIN
  INSERT INTO collection_counts (collection, pages, held, read_once, read_twice, settled, unread, shown,
    documents_known, documents_finished, pages_finished)
  VALUES (OLD.collection, -OLD.pages, -OLD.held, -OLD.read_once, -OLD.read_twice, -OLD.settled, -OLD.unread, -OLD.shown,
    -(OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000'),
    -(OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000' AND OLD.finished = OLD.pages),
    -CASE WHEN OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000' AND OLD.finished = OLD.pages THEN OLD.pages ELSE 0 END)
  ON CONFLICT (collection) DO UPDATE SET pages = pages + excluded.pages, held = held + excluded.held,
    read_once = read_once + excluded.read_once, read_twice = read_twice + excluded.read_twice,
    settled = settled + excluded.settled, unread = unread + excluded.unread, shown = shown + excluded.shown,
    documents_known = documents_known + excluded.documents_known,
    documents_finished = documents_finished + excluded.documents_finished,
    pages_finished = pages_finished + excluded.pages_finished;
END;

-- 0027 never changes a row's collection or document, only its counts, so the difference lands on one row.
CREATE TRIGGER collection_counts_changed AFTER UPDATE OF pages, held, read_once, read_twice, finished, settled, unread, shown
  ON document_totals
BEGIN
  INSERT INTO collection_counts (collection, pages, held, read_once, read_twice, settled, unread, shown,
    documents_known, documents_finished, pages_finished)
  VALUES (NEW.collection, NEW.pages - OLD.pages, NEW.held - OLD.held, NEW.read_once - OLD.read_once,
    NEW.read_twice - OLD.read_twice, NEW.settled - OLD.settled, NEW.unread - OLD.unread, NEW.shown - OLD.shown,
    (NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000')
      - (OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000'),
    (NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000' AND NEW.finished = NEW.pages)
      - (OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000' AND OLD.finished = OLD.pages),
    CASE WHEN NEW.pages > 0 AND NEW.held = 0 AND NEW.document NOT LIKE '%/d000' AND NEW.finished = NEW.pages THEN NEW.pages ELSE 0 END
      - CASE WHEN OLD.pages > 0 AND OLD.held = 0 AND OLD.document NOT LIKE '%/d000' AND OLD.finished = OLD.pages THEN OLD.pages ELSE 0 END)
  ON CONFLICT (collection) DO UPDATE SET pages = pages + excluded.pages, held = held + excluded.held,
    read_once = read_once + excluded.read_once, read_twice = read_twice + excluded.read_twice,
    settled = settled + excluded.settled, unread = unread + excluded.unread, shown = shown + excluded.shown,
    documents_known = documents_known + excluded.documents_known,
    documents_finished = documents_finished + excluded.documents_finished,
    pages_finished = pages_finished + excluded.pages_finished;
END;

-- The fill: this file runs as one batch, so the delete and the fill are atomic. A plain INSERT after the DELETE,
-- never INSERT OR REPLACE: without recursive_triggers a replacing insert skips the delete trigger. The rebuild of
-- both levels is in docs/d1-size-and-cost.md ("Collection counts").
DELETE FROM collection_counts;
INSERT INTO collection_counts (collection, pages, held, read_once, read_twice, settled, unread, shown,
  documents_known, documents_finished, pages_finished)
SELECT collection, sum(pages), sum(held), sum(read_once), sum(read_twice), sum(settled), sum(unread), sum(shown),
  count(*) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000'),
  count(*) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000' AND finished = pages),
  coalesce(sum(pages) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000' AND finished = pages), 0)
FROM document_totals GROUP BY collection;
