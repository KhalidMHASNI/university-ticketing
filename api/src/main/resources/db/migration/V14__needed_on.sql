-- The day for which the requester needs it, in Morocco. The ticket is to be done before that day begins.
ALTER TABLE ticket ADD COLUMN needed_on date;

-- Sets the due date of one ticket, or with null those of all that are not resolved, in one statement. It is the moment
-- when due_hours have been worked since due_from, not counting the waits, or the last closing time before the day on
-- which it is needed, whichever is later: a day that somebody asked for never brings the due date forward.
-- Lock the table calendar first.
CREATE OR REPLACE FUNCTION set_due_dates(only_number bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    first_day   date;
    latest_day  date;
    longest     interval;
    days        integer := 30;
    slot_opens  timestamptz[];
    slot_closes timestamptz[];
    slot_worked bigint[];
BEGIN
    -- One day more on both sides, whatever the time zone of the session.
    SELECT min(due_from)::date - 1, greatest(max(due_from)::date, clock_timestamp()::date, max(needed_on)) + 1,
           make_interval(hours => greatest(max(due_hours), (SELECT max(hours) FROM sla)))
    INTO first_day, latest_day, longest
    FROM ticket
    WHERE number = only_number OR only_number IS NULL AND status IN ('NEW', 'IN_PROGRESS', 'WAITING');

    -- Ends, because the normal week is never empty and neither periods nor yearly days off can fill every year.
    WHILE (SELECT sum(closes - opens) FROM working_slots(latest_day, latest_day + days)) >= longest IS NOT TRUE LOOP
        days := days * 2;
    END LOOP;

    SELECT array_agg(opens ORDER BY opens), array_agg(closes ORDER BY opens), array_agg(worked ORDER BY opens)
    INTO slot_opens, slot_closes, slot_worked
    FROM (SELECT opens, closes,
                 (sum(microseconds(closes - opens)) OVER (ORDER BY opens) - microseconds(closes - opens))::bigint AS worked
          FROM working_slots(first_day, latest_day + days)) AS slots;

    UPDATE ticket t
    SET due_at = new.due_at,
        -- Already announced and still overdue: not announced again.
        overdue_notified_for = CASE WHEN t.overdue_notified_for = t.due_at AND new.due_at < now() THEN new.due_at END
    FROM (
        SELECT number, greatest(slot_opens[slot] + make_interval(secs => (target - slot_worked[slot]) / 1000000.0),
                                -- Null if there is no day or no closing time before it, which greatest leaves out.
                                slot_closes[width_bucket(needed_from, slot_closes)]) AS due_at
        FROM (
            SELECT open.number, open.needed_on::timestamp AT TIME ZONE 'Africa/Casablanca' AS needed_from,
                   working_clock(open.due_from, slot_opens, slot_closes, slot_worked)
                   + coalesce((
                       SELECT sum(working_clock(upper(wait), slot_opens, slot_closes, slot_worked)
                                  - working_clock(lower(wait), slot_opens, slot_closes, slot_worked))::bigint
                       FROM unnest(open.waits) AS wait), 0)
                   + coalesce(open.due_hours, sla.hours) * 3600000000 AS target
            FROM ticket open JOIN sla USING (priority)
            WHERE open.number = only_number
               OR only_number IS NULL AND open.status IN ('NEW', 'IN_PROGRESS', 'WAITING')
        ) AS targets,
        -- Minus one, so that a full day ends at closing time and not when the next day opens.
        width_bucket(target - 1, slot_worked) AS slot
    ) AS new
    WHERE t.number = new.number AND t.due_at <> new.due_at;
END
$$;

-- An agent decides on the day too, so the version covers it.
DROP TRIGGER raise_version ON ticket;
CREATE TRIGGER raise_version BEFORE UPDATE ON ticket FOR EACH ROW
    WHEN ((OLD.status, OLD.assignee_id, OLD.category, OLD.priority, OLD.needed_on)
        IS DISTINCT FROM (NEW.status, NEW.assignee_id, NEW.category, NEW.priority, NEW.needed_on))
    EXECUTE FUNCTION raise_ticket_version();

ALTER TABLE ticket_history
    DROP CONSTRAINT ticket_history_type_check,
    ADD CONSTRAINT ticket_history_type_check
        CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE', 'CATEGORY', 'PRIORITY', 'LINKED', 'UNLINKED', 'NEEDED_ON'));
