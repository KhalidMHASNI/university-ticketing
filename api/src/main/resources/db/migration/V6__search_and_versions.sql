ALTER TABLE ticket ADD COLUMN version integer NOT NULL DEFAULT 1;

-- In the database, so that no change to these columns can forget it.
CREATE FUNCTION raise_ticket_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.version := OLD.version + 1;
    RETURN NEW;
END
$$;
CREATE TRIGGER raise_version BEFORE UPDATE ON ticket FOR EACH ROW
    WHEN ((OLD.status, OLD.assignee_id, OLD.category, OLD.priority)
        IS DISTINCT FROM (NEW.status, NEW.assignee_id, NEW.category, NEW.priority))
    EXECUTE FUNCTION raise_ticket_version();

-- For "contains this text", in lower case. The ICU collation lowers É whatever the locale of the database.
-- Stored, because one or two letters are too few for the index, and lowering everything on each search is slow.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
ALTER TABLE ticket ADD COLUMN search text COLLATE "und-x-icu" NOT NULL GENERATED ALWAYS AS
    (lower((number::text || E'\n' || subject || E'\n' || description) COLLATE "und-x-icu")) STORED;
ALTER TABLE ticket_message ADD COLUMN search text COLLATE "und-x-icu" NOT NULL GENERATED ALWAYS AS
    (lower(body COLLATE "und-x-icu")) STORED;
CREATE INDEX ON ticket USING gin (search gin_trgm_ops);
CREATE INDEX ON ticket_message USING gin (search gin_trgm_ops);
