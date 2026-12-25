-- What people type differently for the same word: ة or ه at the end, ى or ي, "Wi-Fi" or "wifi", the apostrophe of the
-- keyboard or of a book. The help centre folds the same way, see web/lib/text-search.ts.
CREATE OR REPLACE FUNCTION searchable(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    RETURN lower(translate(regexp_replace(normalize(value, NFD), '[\u0300-\u036f\u064b-\u065f]', '', 'g'),
        U&'\0629\0649\2019-\2010\2011\0640', U&'\0647\064A''') COLLATE "und-x-icu");

-- Written again, because the stored texts are folded as before.
ALTER TABLE ticket ALTER search SET EXPRESSION AS
    (searchable(number::text || E'\n' || subject || E'\n' || description));
ALTER TABLE ticket_message ALTER search SET EXPRESSION AS (searchable(body));

-- Tickets are also found by the name of the requester.
ALTER TABLE app_user ADD COLUMN search text COLLATE "und-x-icu" NOT NULL GENERATED ALWAYS AS (searchable(name)) STORED;
CREATE INDEX ON ticket (requester_id);
