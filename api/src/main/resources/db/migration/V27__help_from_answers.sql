-- An answer that would help others, proposed by an agent. An administrator turns it into an article, or refuses it.
CREATE TABLE article_proposal (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number bigint NOT NULL UNIQUE REFERENCES ticket,
    language      text NOT NULL CHECK (language IN ('fr', 'ar', 'en')),
    title         varchar(150) NOT NULL,
    body          varchar(10000) NOT NULL,
    proposed_by   uuid NOT NULL REFERENCES app_user,
    at            timestamptz NOT NULL DEFAULT now()
);

-- The user only so that one person counts once. The API gives nothing but numbers.
CREATE TABLE article_feedback (
    article_id uuid NOT NULL REFERENCES article ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES app_user ON DELETE CASCADE,
    helpful    boolean NOT NULL,
    at         timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (article_id, user_id)
);

-- What was looked for in the help centre and not found. The words and how often, never who.
CREATE TABLE missed_search (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    folded  text NOT NULL UNIQUE,
    words   varchar(100) NOT NULL,
    times   integer NOT NULL DEFAULT 1,
    last_at timestamptz NOT NULL DEFAULT now()
);
