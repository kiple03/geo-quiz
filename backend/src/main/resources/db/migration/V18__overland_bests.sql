-- Overland (ADR 0080): the player's best journey per length, as nothing else is kept.
-- Only adds a table, so the release before it keeps working.
CREATE TABLE overland_bests (
    user_id     bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    length      text        NOT NULL,
    -- How many countries more than a perfect route were named; 0 for a perfect one.
    extra       integer     NOT NULL,
    duration_ms bigint      NOT NULL,
    -- When this best was made. A journey that isn't better leaves the row as it is.
    saved_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, length),
    CONSTRAINT overland_bests_length CHECK (length IN ('short', 'medium', 'long')),
    CONSTRAINT overland_bests_extra CHECK (extra >= 0),
    CONSTRAINT overland_bests_duration CHECK (duration_ms > 0)
);
