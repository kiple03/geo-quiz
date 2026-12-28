-- A to Z (ADR 0077): one row per letter a player has played, not per game, as only the most found
-- is kept. Only adds a table, so the release before it keeps working.
CREATE TABLE letter_results (
    user_id      bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    letter       text        NOT NULL,
    -- The most of its countries found in one go.
    found        integer     NOT NULL,
    -- When all of them were, for the first time. Kept if the letter later gets more countries.
    collected_at timestamptz,
    -- The last time something better was saved.
    updated_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, letter),
    CONSTRAINT letter_results_letter CHECK (letter ~ '^[A-Z]$'),
    CONSTRAINT letter_results_found CHECK (found > 0)
);
