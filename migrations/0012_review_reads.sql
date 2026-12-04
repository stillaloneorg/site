CREATE INDEX lines_settled ON lines(closed_at) WHERE status = 'decided';
