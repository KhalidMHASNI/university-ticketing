-- One row per recipient. Who may still see it is checked again on each read.
CREATE TABLE notification (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- What users see: gaps in the real ids would tell them how much happens elsewhere. Exact in JavaScript.
    public_id     bigint NOT NULL DEFAULT random(1, 9007199254740991),
    recipient_id  uuid NOT NULL REFERENCES app_user,
    ticket_number bigint NOT NULL REFERENCES ticket,
    type          text NOT NULL
                  CHECK (type IN ('NEW_TICKET', 'ASSIGNED', 'REPLY', 'INTERNAL_NOTE', 'STATUS', 'OVERDUE')),
    actor_id      uuid REFERENCES app_user,
    at            timestamptz NOT NULL DEFAULT clock_timestamp(),
    read          boolean NOT NULL DEFAULT false
);

-- For the list, the unread count and the removal of old ones, in this order.
CREATE INDEX ON notification (recipient_id, id);
CREATE INDEX ON notification (recipient_id) INCLUDE (ticket_number, type) WHERE NOT read;
CREATE INDEX ON notification (read, at);

-- The due date of the last alert: another due date may alert again.
ALTER TABLE ticket ADD COLUMN overdue_notified_for timestamptz;
-- Holds only the tickets that still have an alert to come.
CREATE INDEX ON ticket (due_at)
    WHERE status IN ('NEW', 'IN_PROGRESS') AND overdue_notified_for IS DISTINCT FROM due_at;
