-- The minute job settles again, with look-2, the pages a look-1 look left open (settle-moved-lines). The first index
-- holds only look-1's comparisons, so their first and last id cost one row each; the second finds the open lines
-- between the two. No comparison names look-1 any more, so once those pages are done the range is empty.
CREATE INDEX events_look_1 ON events(id) WHERE kind = 'items' AND action = 'third_compared' AND detail ->> '$.look' = 'look-1';
CREATE INDEX lines_open_third ON lines(third) WHERE status = 'open' AND third IS NOT NULL;
