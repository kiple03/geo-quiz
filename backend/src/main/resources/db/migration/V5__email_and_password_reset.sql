-- Email and password reset (ADR 0017).

-- A confirmed address only; one waiting for confirmation is kept with its token below.
-- Stored as typed, unique regardless of case. ASCII only (the app checks the format), so
-- lower() here folds the same letters as the Java code that keys the mail rate limits.
ALTER TABLE users ADD COLUMN email text;
ALTER TABLE users ADD CONSTRAINT users_email_length CHECK (char_length(email) <= 254);
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));

-- Goes up by one with every new password. A session that logged in with an older
-- version ends on its next request (SessionAccountFilter).
ALTER TABLE users ADD COLUMN password_version integer NOT NULL DEFAULT 0;

-- One-time links sent by mail: at most one live link per account and purpose, so a new
-- one replaces the old. Only the SHA-256 hash of a token is stored.
CREATE TABLE account_tokens (
    user_id    bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    purpose    text        NOT NULL,
    token_hash bytea       NOT NULL,
    -- The address to confirm; none for a reset.
    email      text,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, purpose),
    CONSTRAINT account_tokens_token_hash_key UNIQUE (token_hash),
    CONSTRAINT account_tokens_purpose CHECK (purpose IN ('reset-password', 'confirm-email')),
    CONSTRAINT account_tokens_email CHECK ((purpose = 'confirm-email') = (email IS NOT NULL))
);

-- For deleting expired links.
CREATE INDEX account_tokens_expires_at_idx ON account_tokens (expires_at);
