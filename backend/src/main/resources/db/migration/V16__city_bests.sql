-- Find the city (ADR 0078): the player's best round per region and level, as nothing else is kept.
-- Only adds a table, so the release before it keeps working.
CREATE TABLE city_bests (
    user_id  bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- A region's name, or 'World' for the whole world.
    region   text        NOT NULL,
    level    text        NOT NULL,
    found    integer     NOT NULL,
    -- How far off every guess was, added up.
    km       integer     NOT NULL,
    -- When this best was played. A round that isn't better leaves the row as it is.
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, region, level),
    CONSTRAINT city_bests_level CHECK (level IN ('easy', 'hard', 'extreme')),
    CONSTRAINT city_bests_found CHECK (found BETWEEN 0 AND 10),
    CONSTRAINT city_bests_km CHECK (km >= 0)
);
