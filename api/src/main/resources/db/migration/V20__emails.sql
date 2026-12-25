-- The language in which somebody last opened the app, for what is sent to them.
ALTER TABLE app_user ADD COLUMN language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'ar', 'en'));

-- Emails that wait to be sent; a row is gone once it has been handed to the mail server. No content and no address:
-- both are looked up when it is sent.
CREATE TABLE email (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient_id  uuid NOT NULL REFERENCES app_user,
    type          text NOT NULL CHECK (type IN ('QUESTION', 'RESOLVED', 'ATTACHED')),
    ticket_number bigint REFERENCES ticket,
    created_at    timestamptz NOT NULL DEFAULT now(),
    not_before    timestamptz NOT NULL DEFAULT now(),
    CHECK ((type = 'ATTACHED') = (ticket_number IS NULL))
);
