-- Who changed what through admin-only operations. The name is copied, as in ticket_history.
CREATE TABLE audit_log (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id   uuid NOT NULL REFERENCES app_user,
    actor_name text NOT NULL,
    method     text NOT NULL,
    path       text NOT NULL,
    at         timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- The application owns the table, so taking away its rights would not hold: refuse the change itself.
CREATE FUNCTION refuse_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'The audit log is append-only';
END $$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION refuse_audit_change();
