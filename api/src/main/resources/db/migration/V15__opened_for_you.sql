-- For a requester whose ticket was typed by an agent, such as during a call
ALTER TABLE notification
    DROP CONSTRAINT notification_type_check,
    ADD CONSTRAINT notification_type_check
        CHECK (type IN ('NEW_TICKET', 'OPENED_FOR_YOU', 'ASSIGNED', 'REPLY', 'INTERNAL_NOTE', 'STATUS', 'OVERDUE'));
