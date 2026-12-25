-- The ticket that the announcement is about: whoever has the same problem gets a ticket linked to it.
ALTER TABLE announcement ADD COLUMN main_number bigint REFERENCES ticket;

-- Where a ticket comes from, so that nobody reports the same announcement twice. After a move to another entity a person
-- no longer sees their old ticket and may.
ALTER TABLE ticket ADD COLUMN announcement_id uuid REFERENCES announcement ON DELETE SET NULL;
CREATE UNIQUE INDEX ON ticket (announcement_id, requester_id, entity_id) WHERE announcement_id IS NOT NULL;
