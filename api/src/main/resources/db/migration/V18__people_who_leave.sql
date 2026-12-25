-- No role: the last token had none, or an administrator closed the access. Then nothing counts them as an agent.
ALTER TABLE app_user
    ALTER role DROP NOT NULL,
    ADD COLUMN active boolean NOT NULL DEFAULT true,
    ADD CONSTRAINT closed_access_has_no_role CHECK (active OR role IS NULL);

-- For the open tickets of an agent, and for those that somebody opened before they changed entity.
CREATE INDEX ON ticket (assignee_id, updated_at, number);
CREATE INDEX ON ticket (requester_id, updated_at, number);

-- Only the assignee was told that these are overdue. Forgetting it lets the next check tell the whole unit.
-- Here, because a role is lost in three ways: by a token with another one, by a token with none, by an administrator.
CREATE FUNCTION announce_tickets_left_behind() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE ticket SET overdue_notified_for = NULL WHERE number = ANY (ARRAY(
        SELECT number FROM ticket
        WHERE assignee_id = NEW.id AND status IN ('NEW', 'IN_PROGRESS') AND overdue_notified_for IS NOT NULL
        ORDER BY number FOR NO KEY UPDATE));
    RETURN NULL;
END
$$;
CREATE TRIGGER agent_left AFTER UPDATE OF role ON app_user FOR EACH ROW
    WHEN (OLD.role <> 'REQUESTER' AND (NEW.role = 'REQUESTER' OR NEW.role IS NULL))
    EXECUTE FUNCTION announce_tickets_left_behind();
