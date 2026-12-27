-- Who opened which ticket or file, in the same append-only log. Set for reads only.
ALTER TABLE audit_log ADD COLUMN ticket_number bigint REFERENCES ticket;
CREATE INDEX audit_log_reads ON audit_log (ticket_number, actor_id, at) WHERE ticket_number IS NOT NULL;
-- There are far more reads than changes, which have a page of their own.
CREATE INDEX audit_log_changes ON audit_log (id) WHERE ticket_number IS NULL;
