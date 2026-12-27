-- "States and counties" (ADR 0069): one row per finished game of a logged-in player, Find it and
-- Fill the map alike, apart from the countries' rounds and maps. Only adds a table, so the release
-- before it keeps working.
CREATE TABLE area_results (
    id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Chosen by the client; sending the same game again finds it here instead of saving it twice.
    client_result_id uuid        NOT NULL,
    -- 'no' or 'us': whose counties or states.
    country          text        NOT NULL,
    -- 'find' or 'fill'.
    game             text        NOT NULL,
    -- Right answers, or places found, of this many; both worked out by the server.
    score            integer     NOT NULL,
    total            integer     NOT NULL,
    -- The playing time, time away left out.
    duration_ms      bigint      NOT NULL,
    started_at       timestamptz NOT NULL,
    finished_at      timestamptz NOT NULL,
    saved_at         timestamptz NOT NULL DEFAULT now(),
    -- The places answered right or found, in that order.
    right_ids        text[]      NOT NULL,
    CONSTRAINT area_results_game CHECK (game IN ('find', 'fill')),
    CONSTRAINT area_results_score_range CHECK (total > 0 AND score BETWEEN 0 AND total),
    CONSTRAINT area_results_right_ids CHECK (cardinality(right_ids) = score),
    CONSTRAINT area_results_times_in_order CHECK (finished_at >= started_at AND duration_ms >= 0),
    CONSTRAINT area_results_client_id_key UNIQUE (user_id, client_result_id)
);

-- A player's games, newest first.
CREATE INDEX area_results_user_saved_idx ON area_results (user_id, saved_at DESC);

-- The leaderboard reads one country's maps.
CREATE INDEX area_results_board_idx ON area_results (country, game);
