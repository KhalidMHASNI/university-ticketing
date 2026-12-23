-- One row. Changing it is what makes administrators, and tickets that need a due date, wait for each other.
CREATE TABLE calendar (
    one_row boolean PRIMARY KEY DEFAULT true CHECK (one_row),
    version integer NOT NULL DEFAULT 1
);
INSERT INTO calendar DEFAULT VALUES;

-- Other hours for a while, such as Ramadan or summer.
CREATE TABLE calendar_period (
    id        integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name_fr   varchar(100) NOT NULL,
    name_ar   varchar(100) NOT NULL,
    name_en   varchar(100) NOT NULL,
    starts_on date NOT NULL CHECK (starts_on >= '2000-01-01'),
    ends_on   date NOT NULL CHECK (ends_on <= '2100-12-31'),
    CHECK (ends_on - starts_on BETWEEN 0 AND 365),
    EXCLUDE USING gist (daterange(starts_on, ends_on, '[]') WITH &&)
);

-- Local time. Without a period: the normal week.
CREATE TABLE working_hours (
    period_id integer REFERENCES calendar_period ON DELETE CASCADE,
    weekday   integer NOT NULL CHECK (weekday BETWEEN 1 AND 7), -- 1 is Monday
    opens     time NOT NULL,
    closes    time NOT NULL CHECK (closes > opens)
);
INSERT INTO working_hours (weekday, opens, closes) SELECT weekday, '08:30', '16:30' FROM generate_series(1, 5) AS weekday;

CREATE TABLE day_off (
    name_fr varchar(100) NOT NULL,
    name_ar varchar(100) NOT NULL,
    name_en varchar(100) NOT NULL,
    date    date NOT NULL CHECK (date BETWEEN '2000-01-01' AND '2100-12-31'),
    yearly  boolean NOT NULL -- then the year does not count
);
-- The fixed ones only: religious days depend on the moon, so an administrator enters them.
INSERT INTO day_off (name_fr, name_ar, name_en, date, yearly) VALUES
    ('Nouvel an', 'رأس السنة الميلادية', 'New Year''s Day', '2026-01-01', true),
    ('Manifeste de l’Indépendance', 'ذكرى تقديم وثيقة الاستقلال', 'Independence Manifesto Day', '2026-01-11', true),
    ('Nouvel an amazigh', 'رأس السنة الأمازيغية', 'Amazigh New Year', '2026-01-14', true),
    ('Fête du Travail', 'عيد الشغل', 'Labour Day', '2026-05-01', true),
    ('Fête du Trône', 'عيد العرش', 'Throne Day', '2026-07-30', true),
    ('Journée de Oued Ed-Dahab', 'يوم وادي الذهب', 'Oued Ed-Dahab Day', '2026-08-14', true),
    ('Révolution du Roi et du Peuple', 'ذكرى ثورة الملك والشعب', 'Revolution of the King and the People', '2026-08-20', true),
    ('Fête de la Jeunesse', 'عيد الشباب', 'Youth Day', '2026-08-21', true),
    ('Fête de l’Unité', 'عيد الوحدة', 'Unity Day', '2026-10-31', true),
    ('Marche verte', 'عيد المسيرة الخضراء', 'Green March Day', '2026-11-06', true),
    ('Fête de l’Indépendance', 'عيد الاستقلال', 'Independence Day', '2026-11-18', true);

-- The working time from the first to the last day. PostgreSQL knows when Morocco changes its clocks.
CREATE FUNCTION working_slots(first_day date, last_day date)
    RETURNS TABLE (opens timestamptz, closes timestamptz) LANGUAGE sql STABLE AS $$
    SELECT (day + h.opens) AT TIME ZONE 'Africa/Casablanca', (day + h.closes) AT TIME ZONE 'Africa/Casablanca'
    FROM (SELECT first_day + n AS day FROM generate_series(0, last_day - first_day) AS n) AS days
    LEFT JOIN calendar_period p ON day BETWEEN p.starts_on AND p.ends_on
    JOIN working_hours h ON h.period_id IS NOT DISTINCT FROM p.id AND h.weekday = extract(isodow FROM day)
    WHERE NOT EXISTS (
        SELECT FROM day_off WHERE date = day OR yearly AND to_char(date, 'MMDD') = to_char(day, 'MMDD'))
$$;

CREATE FUNCTION microseconds(duration interval) RETURNS bigint LANGUAGE sql IMMUTABLE STRICT
    RETURN (extract(epoch FROM duration) * 1000000)::bigint;

-- The working time passed at a moment, in microseconds since the first slot. worked is the time in the slots before each.
CREATE FUNCTION working_clock(moment timestamptz, opens timestamptz[], closes timestamptz[], worked bigint[])
    RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(worked[slot] + microseconds(least(moment, closes[slot]) - opens[slot]), 0)
    FROM width_bucket(moment, opens) AS slot
$$;

ALTER TABLE ticket
    ADD COLUMN due_hours integer,  -- working hours allowed when due_from or the priority was last set
    ADD COLUMN waits tstzmultirange NOT NULL DEFAULT '{}';  -- since due_from

-- Sets the due date of one ticket, or with null those of all that are not resolved, in one statement. It is the moment
-- when due_hours have been worked since due_from, not counting the waits. Lock the table calendar first.
CREATE FUNCTION set_due_dates(only_number bigint) RETURNS void LANGUAGE plpgsql AS $$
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
    SELECT min(due_from)::date - 1, greatest(max(due_from), clock_timestamp())::date + 1,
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
        SELECT number, slot_opens[slot] + make_interval(secs => (target - slot_worked[slot]) / 1000000.0) AS due_at
        FROM (
            SELECT open.number,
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

-- The hours were hours of the clock, 24 a day. Now a day is 8 and a week 40; up to 8 hours stay as they are.
UPDATE sla SET hours = CASE WHEN hours <= 8 THEN hours
                            WHEN hours < 168 THEN least(40, greatest(8, round(hours / 3.0)))
                            ELSE least(2000, round(hours * 40 / 168.0)) END;
ALTER TABLE sla DROP CONSTRAINT sla_hours_check, ADD CHECK (hours BETWEEN 1 AND 2000);

-- due_from contained the time waited, by the clock. The history gives both apart. A closed ticket never needs them again.
UPDATE ticket t
SET due_hours = sla.hours, due_from = coalesce(past.reopened_at, t.created_at), waits = coalesce(past.waits, '{}')
FROM sla, ticket same
LEFT JOIN (
    SELECT ticket_number, max(reopened_at) AS reopened_at,
           range_agg(tstzrange(at, next_at))
               FILTER (WHERE new_value = 'WAITING' AND next_at > at AND at > coalesce(reopened_at, '-infinity')) AS waits
    FROM (
        SELECT ticket_number, new_value, at,
               lead(at) OVER (PARTITION BY ticket_number ORDER BY id) AS next_at,
               max(at) FILTER (WHERE old_value = 'RESOLVED' AND new_value = 'IN_PROGRESS')
                   OVER (PARTITION BY ticket_number) AS reopened_at
        FROM ticket_history WHERE type = 'STATUS'
    ) AS move
    GROUP BY ticket_number
) AS past ON past.ticket_number = same.number
WHERE same.number = t.number AND sla.priority = t.priority AND t.status <> 'CLOSED';

-- Resolved tickets keep the due date that the statistics compare them with.
SELECT set_due_dates(NULL);
