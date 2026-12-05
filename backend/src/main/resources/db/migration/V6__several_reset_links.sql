-- Up to three live reset links per account (ADR 0017): a reset asked for by someone else
-- (usernames are public) no longer replaces the link the owner is about to open. Still at
-- most one confirmation link per account: a new address replaces the one waiting.
ALTER TABLE account_tokens DROP CONSTRAINT account_tokens_pkey;
ALTER TABLE account_tokens ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;
CREATE UNIQUE INDEX account_tokens_one_confirmation
    ON account_tokens (user_id) WHERE purpose = 'confirm-email';
CREATE INDEX account_tokens_user_id_purpose_idx ON account_tokens (user_id, purpose);
