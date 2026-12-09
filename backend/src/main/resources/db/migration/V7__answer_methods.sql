-- Answer methods (ADR 0022): how the player answered, saved with the round and part of a
-- leaderboard's key. Rounds saved before had today's method: clicking the map in the map
-- game, picking from four in the others.
ALTER TABLE rounds ADD COLUMN answer_method text;
UPDATE rounds SET answer_method = CASE WHEN mode_id = 'map-click' THEN 'click' ELSE 'pick' END;
ALTER TABLE rounds ALTER COLUMN answer_method SET NOT NULL;
ALTER TABLE rounds ADD CONSTRAINT rounds_answer_method_known
    CHECK (answer_method IN ('click', 'pick', 'type'));

-- A board reads the rounds of one mode, method and region choice.
CREATE INDEX rounds_mode_method_regions_idx ON rounds (mode_id, answer_method, regions);
DROP INDEX rounds_mode_regions_idx;

-- A player's rounds of one game, newest first (GET /api/rounds/mine?mode=).
CREATE INDEX rounds_user_mode_saved_id_idx ON rounds (user_id, mode_id, saved_at DESC, id DESC);

-- A typed answer: the country the client matched the text to (null: none, a wrong answer),
-- and the text as typed. Only type rounds have either.
ALTER TABLE round_answers ALTER COLUMN answer DROP NOT NULL;
ALTER TABLE round_answers ADD COLUMN typed text;
