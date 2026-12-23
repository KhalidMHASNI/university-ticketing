-- Hours allowed to resolve a ticket.
CREATE TABLE sla (
    priority text PRIMARY KEY CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    hours    integer NOT NULL CHECK (hours BETWEEN 1 AND 8760)
);
INSERT INTO sla (priority, hours) VALUES ('URGENT', 4), ('HIGH', 24), ('NORMAL', 72), ('LOW', 168);

ALTER TABLE ticket ADD COLUMN IF NOT EXISTS due_at timestamptz;
ALTER TABLE ticket ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
-- due_from is the creation or the last reopening, plus the time spent WAITING since. The hours are counted from it.
ALTER TABLE ticket ADD COLUMN due_from timestamptz, ADD COLUMN waiting_since timestamptz;

-- Existing tickets get the dates that their history gives.
UPDATE ticket t
SET due_from = COALESCE(past.reopened_at, t.created_at) + make_interval(secs => COALESCE(past.waited, 0)),
    waiting_since = CASE WHEN t.status = 'WAITING' THEN COALESCE(past.waiting_at, t.updated_at) END,
    resolved_at = CASE WHEN t.status IN ('RESOLVED', 'CLOSED') THEN COALESCE(past.resolved_at, t.updated_at) END
FROM ticket same
LEFT JOIN (
    SELECT ticket_number,
           max(reopened_at) AS reopened_at,
           max(at) FILTER (WHERE new_value = 'WAITING') AS waiting_at,
           max(at) FILTER (WHERE new_value = 'RESOLVED') AS resolved_at,
           sum(extract(epoch FROM next_at - at))
               FILTER (WHERE new_value = 'WAITING' AND at > COALESCE(reopened_at, '-infinity')) AS waited
    FROM (
        SELECT ticket_number, new_value, at,
               lead(at) OVER (PARTITION BY ticket_number ORDER BY id) AS next_at,
               max(at) FILTER (WHERE old_value = 'RESOLVED' AND new_value = 'IN_PROGRESS')
                   OVER (PARTITION BY ticket_number) AS reopened_at
        FROM ticket_history WHERE type = 'STATUS'
    ) AS move
    GROUP BY ticket_number
) AS past ON past.ticket_number = same.number
WHERE same.number = t.number;

UPDATE ticket t SET due_at = t.due_from + make_interval(hours => sla.hours) FROM sla WHERE sla.priority = t.priority;

ALTER TABLE ticket
    ALTER COLUMN due_at SET NOT NULL,
    ALTER COLUMN due_from SET NOT NULL,
    ALTER COLUMN due_from SET DEFAULT now();

ALTER TABLE ticket_history
    DROP CONSTRAINT ticket_history_type_check,
    ADD CONSTRAINT ticket_history_type_check
        CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE', 'CATEGORY', 'PRIORITY'));
