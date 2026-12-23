-- Lower case and without accents: "ecole" finds "École". For Arabic, without vowel signs and hamzas,
-- which are often left out when typing. NFD writes a letter and its marks separately.
CREATE FUNCTION searchable(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    RETURN lower(regexp_replace(normalize(value, NFD), '[\u0300-\u036f\u064b-\u065f]', '', 'g') COLLATE "und-x-icu");

ALTER TABLE ticket ALTER search SET EXPRESSION AS
    (searchable(number::text || E'\n' || subject || E'\n' || description));
ALTER TABLE ticket_message ALTER search SET EXPRESSION AS (searchable(body));
