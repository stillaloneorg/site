-- Running award totals for Rankings and the header's points (add-running-totals D1, D2).
-- Awards and points of ledger rows that are not held, by person, team ('' for none), kind of work and
-- collection, for all time (period 'all') and for each ledger month. The triggers only add up what the
-- ledger holds; acceptance and rates stay in src/desk/accept.ts. A row at 0 counts as absent.
CREATE TABLE award_totals (
  period TEXT NOT NULL,
  person TEXT NOT NULL,
  team TEXT NOT NULL,
  work TEXT NOT NULL,
  collection TEXT NOT NULL,
  awards INTEGER NOT NULL,
  points INTEGER NOT NULL,
  PRIMARY KEY (period, person, team, work, collection)
) WITHOUT ROWID;

CREATE TRIGGER award_totals_added AFTER INSERT ON ledger WHEN NEW.status <> 'held'
BEGIN
  INSERT INTO award_totals (period, person, team, work, collection, awards, points)
  VALUES ('all', NEW.person, coalesce(NEW.team, ''), NEW.work, NEW.collection, 1, NEW.points),
    (NEW.month, NEW.person, coalesce(NEW.team, ''), NEW.work, NEW.collection, 1, NEW.points)
  ON CONFLICT (period, person, team, work, collection)
  DO UPDATE SET awards = awards + excluded.awards, points = points + excluded.points;
END;

-- The old row comes off and the new one goes on, so a hold, a release and a correction by hand all count.
CREATE TRIGGER award_totals_changed AFTER UPDATE OF status, person, team, work, collection, points, month ON ledger
BEGIN
  INSERT INTO award_totals (period, person, team, work, collection, awards, points)
  SELECT p.period, OLD.person, coalesce(OLD.team, ''), OLD.work, OLD.collection, -1, -OLD.points
  FROM (SELECT 'all' AS period UNION ALL SELECT OLD.month) p WHERE OLD.status <> 'held'
  ON CONFLICT (period, person, team, work, collection)
  DO UPDATE SET awards = awards + excluded.awards, points = points + excluded.points;
  INSERT INTO award_totals (period, person, team, work, collection, awards, points)
  SELECT p.period, NEW.person, coalesce(NEW.team, ''), NEW.work, NEW.collection, 1, NEW.points
  FROM (SELECT 'all' AS period UNION ALL SELECT NEW.month) p WHERE NEW.status <> 'held'
  ON CONFLICT (period, person, team, work, collection)
  DO UPDATE SET awards = awards + excluded.awards, points = points + excluded.points;
END;

-- The fill, and the rebuild: this file runs as one batch, so the delete and the fill are atomic (D6).
-- Run them by hand only as one atomic batch, never statement by statement (docs/d1-size-and-cost.md).
DELETE FROM award_totals;
INSERT OR REPLACE INTO award_totals (period, person, team, work, collection, awards, points)
SELECT 'all', person, coalesce(team, ''), work, collection, count(*), sum(points)
FROM ledger WHERE status <> 'held' GROUP BY person, coalesce(team, ''), work, collection
UNION ALL
SELECT month, person, coalesce(team, ''), work, collection, count(*), sum(points)
FROM ledger WHERE status <> 'held' GROUP BY month, person, coalesce(team, ''), work, collection;
