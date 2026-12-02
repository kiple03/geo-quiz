-- Player accounts (ADR 0011). Usernames are public, stored as typed, and unique regardless
-- of case: the index on lower(username) enforces that, and serves the lookup at login.
CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      text        NOT NULL,
    password_hash text        NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_username_format CHECK (username ~ '^[A-Za-z0-9_-]{3,20}$')
);

CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username));
