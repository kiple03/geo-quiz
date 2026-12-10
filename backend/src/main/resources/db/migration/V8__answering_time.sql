-- A round's time stops while an answer shows (ADR 0026). Each answer has when its question
-- was asked, and a round's time is how long its questions were asked, worked out by the
-- server when the round is saved; bests and boards rank by it.
ALTER TABLE round_answers ADD COLUMN asked_at timestamptz;
-- Rounds saved before had no such time: each question was asked when the one before was
-- answered, the first when the round started.
UPDATE round_answers a
SET asked_at = coalesce(
    (SELECT p.answered_at FROM round_answers p
     WHERE p.round_id = a.round_id AND p.position = a.position - 1),
    (SELECT r.started_at FROM rounds r WHERE r.id = a.round_id));
ALTER TABLE round_answers ALTER COLUMN asked_at SET NOT NULL;
ALTER TABLE round_answers ADD CONSTRAINT round_answers_times_in_order
    CHECK (answered_at >= asked_at);

ALTER TABLE rounds ADD COLUMN duration_ms bigint;
-- Rounds saved before keep the time they were ranked by: from the start to the end.
UPDATE rounds SET duration_ms = round(extract(epoch FROM finished_at - started_at) * 1000);
ALTER TABLE rounds ALTER COLUMN duration_ms SET NOT NULL;
ALTER TABLE rounds ADD CONSTRAINT rounds_duration_not_negative CHECK (duration_ms >= 0);
