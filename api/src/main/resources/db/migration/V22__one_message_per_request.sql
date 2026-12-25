-- The id that a form gave to its message: sent twice, it is written once. Null for the messages from before, and optional.
ALTER TABLE ticket_message ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX ON ticket_message (ticket_number, author_id, request_id) WHERE request_id IS NOT NULL;
