-- The Daily voyage (ADR 0068): one row per day a logged-in player finished the day's round. Streaks,
-- days off, stamps and the day's board are worked out from these. Only adds tables, so the
-- release before it keeps working.
CREATE TABLE voyage_rounds (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- The voyage's day, from midnight to midnight in Oslo; the day the round was started.
    day         date        NOT NULL,
    score       integer     NOT NULL,
    total       integer     NOT NULL,
    -- How long the questions were asked (ADR 0026), time away from the page included.
    duration_ms bigint      NOT NULL,
    started_at  timestamptz NOT NULL,
    finished_at timestamptz NOT NULL,
    saved_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT voyage_rounds_score_range CHECK (total > 0 AND score BETWEEN 0 AND total),
    CONSTRAINT voyage_rounds_times_in_order CHECK (finished_at >= started_at AND duration_ms >= 0),
    -- One try a day: the first one finished counts.
    CONSTRAINT voyage_rounds_user_day_key UNIQUE (user_id, day)
);

-- A day's board.
CREATE INDEX voyage_rounds_day_idx ON voyage_rounds (day);

-- The round's questions, each from a game mode of its own, and how they were answered.
CREATE TABLE voyage_answers (
    voyage_round_id bigint      NOT NULL REFERENCES voyage_rounds (id) ON DELETE CASCADE,
    position        integer     NOT NULL,
    mode_id         text        NOT NULL,
    answer_method   text        NOT NULL,
    target_id       text        NOT NULL,
    -- Null for typed text that named no country.
    answer          text,
    typed           text,
    correct         boolean     NOT NULL,
    asked_at        timestamptz NOT NULL,
    answered_at     timestamptz NOT NULL,
    PRIMARY KEY (voyage_round_id, position)
);
