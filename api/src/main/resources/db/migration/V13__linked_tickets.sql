-- The main ticket of a problem that many people report. One level only, which TicketService checks under its locks.
-- The version trigger leaves it out on purpose: the version would tell requesters about other people's tickets.
ALTER TABLE ticket ADD COLUMN main_number bigint REFERENCES ticket CHECK (main_number <> number);
CREATE INDEX ON ticket (main_number) WHERE main_number IS NOT NULL;

ALTER TABLE ticket_history
    DROP CONSTRAINT ticket_history_type_check,
    ADD CONSTRAINT ticket_history_type_check
        CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE', 'CATEGORY', 'PRIORITY', 'LINKED', 'UNLINKED'));

-- Whether the author was an agent or administrator when they wrote it. The role in app_user is only the present one.
ALTER TABLE ticket_message ADD COLUMN from_staff boolean NOT NULL DEFAULT false;

-- Certain: internal notes, and the messages of whoever opened the ticket, which only requesters can do.
-- The others follow the author's present role, unless something they did later shows that they still had the other one.
-- That stays wrong for someone whose role changed and who did nothing telling between the message and the change.
UPDATE ticket_message m SET from_staff = true
FROM ticket t, app_user author
LEFT JOIN (SELECT requester_id AS id, max(created_at) AS at FROM ticket GROUP BY 1) AS as_requester USING (id)
LEFT JOIN (
    SELECT id, max(at) AS at
    FROM (
        SELECT author_id AS id, created_at AS at FROM ticket_message WHERE internal
        UNION ALL
        SELECT actor_id, at FROM ticket_history
        WHERE type IN ('ASSIGNEE', 'CATEGORY', 'PRIORITY') OR type = 'STATUS' AND new_value <> 'IN_PROGRESS'
    ) AS acts
    GROUP BY id
) AS as_staff USING (id)
WHERE t.number = m.ticket_number AND author.id = m.author_id
  AND (m.internal OR t.requester_id <> m.author_id AND CASE author.role
          WHEN 'REQUESTER' THEN m.created_at <= as_staff.at
          ELSE (m.created_at <= as_requester.at) IS NOT TRUE
      END);

ALTER TABLE ticket_message ALTER from_staff DROP DEFAULT;
