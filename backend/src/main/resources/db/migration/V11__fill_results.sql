-- Fill the map (ADRs 0044, 0047): one row per finished game of a logged-in player. Only adds a
-- table, so the release before it keeps working.
CREATE TABLE fill_results (
    id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Chosen by the client; sending the same game again finds it here instead of saving it twice.
    client_result_id uuid        NOT NULL,
    -- A Country.region value; null for the whole world.
    region           text,
    hard             boolean     NOT NULL,
    found            integer     NOT NULL,
    -- How many countries the area has, worked out by the server.
    total            integer     NOT NULL,
    -- The playing time: the clock, time away left out.
    duration_ms      bigint      NOT NULL,
    started_at       timestamptz NOT NULL,
    finished_at      timestamptz NOT NULL,
    saved_at         timestamptz NOT NULL DEFAULT now(),
    -- The countries found, in the order found (for the atlas of known countries, #107).
    found_ids        text[]      NOT NULL,
    CONSTRAINT fill_results_found_range CHECK (total > 0 AND found BETWEEN 0 AND total),
    CONSTRAINT fill_results_found_ids CHECK (cardinality(found_ids) = found),
    CONSTRAINT fill_results_times_in_order CHECK (finished_at >= started_at AND duration_ms >= 0),
    CONSTRAINT fill_results_client_id_key UNIQUE (user_id, client_result_id)
);

-- A player's games, newest first.
CREATE INDEX fill_results_user_saved_idx ON fill_results (user_id, saved_at DESC);

-- The board reads the whole world in normal mode.
CREATE INDEX fill_results_board_idx ON fill_results (region, hard);
