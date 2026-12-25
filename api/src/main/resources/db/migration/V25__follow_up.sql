-- What happens by itself, after so many working days. Null, as at first, is off.
CREATE TABLE follow_up (
    only_row          boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    remind_after_days integer CHECK (remind_after_days BETWEEN 1 AND 30),
    close_after_days  integer CHECK (close_after_days BETWEEN 3 AND 60),
    version           integer NOT NULL DEFAULT 1
);
CREATE TRIGGER check_version BEFORE UPDATE ON follow_up FOR EACH ROW EXECUTE FUNCTION check_version();
INSERT INTO follow_up DEFAULT VALUES;

ALTER TABLE ticket
    ADD COLUMN reminded_for timestamptz,  -- the waiting_since of the wait that the requester was reminded of
    ADD COLUMN closes_on date;            -- announced: the last day to reopen the ticket, in Morocco

-- Nobody did what happened by itself.
ALTER TABLE ticket_history
    ALTER actor_id DROP NOT NULL,
    ALTER actor_name DROP NOT NULL,
    ADD CHECK ((actor_id IS NULL) = (actor_name IS NULL)),
    DROP CONSTRAINT ticket_history_type_check,
    ADD CONSTRAINT ticket_history_type_check
        CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE', 'CATEGORY', 'PRIORITY', 'LINKED', 'UNLINKED', 'NEEDED_ON',
                        'FILE_DELETED', 'INTERNAL_FILE_DELETED', 'REMINDED', 'CLOSING'));

ALTER TABLE notification
    DROP CONSTRAINT notification_type_check,
    ADD CONSTRAINT notification_type_check
        CHECK (type IN ('NEW_TICKET', 'OPENED_FOR_YOU', 'ASSIGNED', 'REPLY', 'INTERNAL_NOTE', 'STATUS', 'OVERDUE',
                        'REMINDER', 'CLOSING_SOON'));

-- The days in Morocco on which somebody works, by the calendar.
CREATE FUNCTION working_days(first_day date, last_day date) RETURNS SETOF date LANGUAGE sql STABLE AS $$
    SELECT DISTINCT (opens AT TIME ZONE 'Africa/Casablanca')::date FROM working_slots(first_day, last_day)
$$;
