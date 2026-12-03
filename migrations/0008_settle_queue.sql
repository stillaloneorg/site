CREATE INDEX events_decision_person ON events(person, at) WHERE kind = 'decision';
