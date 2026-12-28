-- How often something happened on a day, as a number and nothing else (ADR 0070): visits and the
-- games finished by players who aren't logged in. What is saved with an account isn't here: it is
-- counted from its own table.
CREATE TABLE daily_counts (
    -- From midnight to midnight in Oslo.
    day   date   NOT NULL,
    -- 'visit', or 'logged-out:' and the game's id.
    what  text   NOT NULL,
    count bigint NOT NULL,
    PRIMARY KEY (day, what),
    CONSTRAINT daily_counts_positive CHECK (count > 0)
);
