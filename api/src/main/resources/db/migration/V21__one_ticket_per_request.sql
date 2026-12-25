-- The id that a form gave to its ticket: sent twice, it opens one ticket. Null for the tickets from before, and optional.
ALTER TABLE ticket ADD COLUMN request_id uuid, ADD UNIQUE (requester_id, request_id);
