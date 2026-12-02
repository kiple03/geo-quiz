-- Saved rounds (ADR 0012): one row per finished round of a logged-in player, and one per
-- question in round_answers. The server computes `correct` and `score`; the times come
-- from the client's clock, except saved_at.
CREATE TABLE rounds (
    id              bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Chosen by the client; sending the same round again finds it here instead of saving
    -- it twice.
    client_round_id uuid        NOT NULL,
    mode_id         text        NOT NULL,
    -- Country.region values, sorted; empty = the whole world.
    regions         text[]      NOT NULL,
    score           integer     NOT NULL,
    total           integer     NOT NULL,
    started_at      timestamptz NOT NULL,
    finished_at     timestamptz NOT NULL,
    saved_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT rounds_score_range CHECK (total > 0 AND score BETWEEN 0 AND total),
    CONSTRAINT rounds_times_in_order CHECK (finished_at >= started_at),
    CONSTRAINT rounds_client_round_id_key UNIQUE (user_id, client_round_id)
);

-- A player's rounds, newest first.
CREATE INDEX rounds_user_saved_idx ON rounds (user_id, saved_at DESC);

CREATE TABLE round_answers (
    round_id    bigint      NOT NULL REFERENCES rounds (id) ON DELETE CASCADE,
    -- 0 for the first question.
    position    integer     NOT NULL,
    target_id   text        NOT NULL,
    answer      text        NOT NULL,
    correct     boolean     NOT NULL,
    answered_at timestamptz NOT NULL,
    PRIMARY KEY (round_id, position)
);
