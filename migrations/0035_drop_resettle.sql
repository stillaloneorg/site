-- The step that settled again the pages look-1 left open is done and gone (settle-moved-lines 3.1). Apply after the deploy
-- that removes it: its statement names both indexes.
DROP INDEX events_look_1;
DROP INDEX lines_open_third;
DELETE FROM job_runs WHERE job = 'resettle';
