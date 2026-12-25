-- What administrators edit gets a version, as the calendar has: whoever saves says which version they saw.
CREATE FUNCTION check_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    -- A missing version stays missing, which the column refuses.
    IF NEW.version <> OLD.version THEN
        RAISE EXCEPTION 'Changed by someone else' USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    NEW.version := NEW.version + 1;
    RETURN NEW;
END $$;

ALTER TABLE article ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE service ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE template ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE announcement ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE entity ADD COLUMN version integer NOT NULL DEFAULT 1;
-- The hours are always saved together, so all rows have the same version.
ALTER TABLE sla ADD COLUMN version integer NOT NULL DEFAULT 1;

CREATE TRIGGER check_version BEFORE UPDATE ON article FOR EACH ROW EXECUTE FUNCTION check_version();
CREATE TRIGGER check_version BEFORE UPDATE ON service FOR EACH ROW EXECUTE FUNCTION check_version();
CREATE TRIGGER check_version BEFORE UPDATE ON template FOR EACH ROW EXECUTE FUNCTION check_version();
CREATE TRIGGER check_version BEFORE UPDATE ON announcement FOR EACH ROW EXECUTE FUNCTION check_version();
CREATE TRIGGER check_version BEFORE UPDATE ON entity FOR EACH ROW EXECUTE FUNCTION check_version();
CREATE TRIGGER check_version BEFORE UPDATE ON sla FOR EACH ROW EXECUTE FUNCTION check_version();

-- A deleted file leaves its name. NEEDED_ON comes from V14.
ALTER TABLE ticket_history
    DROP CONSTRAINT ticket_history_type_check,
    ADD CONSTRAINT ticket_history_type_check
        CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE', 'CATEGORY', 'PRIORITY', 'LINKED', 'UNLINKED', 'NEEDED_ON',
                        'FILE_DELETED', 'INTERNAL_FILE_DELETED'));
