CREATE TABLE ticket (
    number       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_id    uuid NOT NULL REFERENCES entity,
    requester_id uuid NOT NULL REFERENCES app_user,
    assignee_id  uuid REFERENCES app_user,
    category     text NOT NULL CHECK (category IN ('ACCOUNT', 'NETWORK', 'HARDWARE', 'SOFTWARE', 'WEBSITE', 'OTHER')),
    priority     text NOT NULL CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    status       text NOT NULL DEFAULT 'NEW'
                 CHECK (status IN ('NEW', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED')),
    subject      varchar(150) NOT NULL,
    description  varchar(5000) NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- One per way of listing: everything, one entity, one status. Read backwards for the last updated first.
CREATE INDEX ON ticket (updated_at, number);
CREATE INDEX ON ticket (entity_id, updated_at, number);
CREATE INDEX ON ticket (status, updated_at, number);

-- clock_timestamp(), because now() is the start of the transaction, before it waited for the ticket's lock.
CREATE TABLE ticket_message (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_number bigint NOT NULL REFERENCES ticket,
    author_id     uuid NOT NULL REFERENCES app_user,
    body          varchar(5000) NOT NULL,
    internal      boolean NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON ticket_message (ticket_number, id);

-- Names are copied, so that the history keeps them as they were.
CREATE TABLE ticket_history (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_number bigint NOT NULL REFERENCES ticket,
    actor_id      uuid NOT NULL REFERENCES app_user,
    actor_name    text NOT NULL,
    type          text NOT NULL CHECK (type IN ('CREATED', 'STATUS', 'ASSIGNEE')),
    old_value     text,
    new_value     text,
    at            timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON ticket_history (ticket_number, id);
