-- What an agent asked for, copied from the service in all its languages: the service may say something else later.
-- An array of objects with textFr, textAr and textEn.
ALTER TABLE ticket_message
    ADD COLUMN points jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(points) = 'array');
