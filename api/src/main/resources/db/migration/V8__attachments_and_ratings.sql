-- shortcut: files live in the database, so that every API replica sees them without extra infrastructure.
-- Move them to object storage when they slow down backups or outgrow the database volume (about 50 GB).
CREATE TABLE attachment (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number bigint NOT NULL REFERENCES ticket,
    author_id     uuid NOT NULL REFERENCES app_user,
    file_name     text NOT NULL,
    content_type  text NOT NULL,
    content       bytea NOT NULL,
    internal      boolean NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON attachment (ticket_number, created_at);

-- Not compressed, so that a download can read one piece without reading the whole file.
ALTER TABLE attachment ALTER content SET STORAGE EXTERNAL;

CREATE TABLE ticket_rating (
    ticket_number bigint PRIMARY KEY REFERENCES ticket,
    score         smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
    comment       varchar(1000),
    at            timestamptz NOT NULL DEFAULT clock_timestamp()
);
