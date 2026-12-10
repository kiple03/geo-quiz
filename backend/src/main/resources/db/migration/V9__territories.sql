-- Territories (ADR 0027): whether the round also asked about territories, saved with it and part
-- of a leaderboard's key. Rounds saved before asked about every place, territories included.
ALTER TABLE rounds ADD COLUMN territories boolean;
UPDATE rounds SET territories = true;
ALTER TABLE rounds ALTER COLUMN territories SET NOT NULL;

-- A board reads the rounds of one mode, method, setting and region choice.
CREATE INDEX rounds_mode_method_territories_regions_idx
    ON rounds (mode_id, answer_method, territories, regions);
DROP INDEX rounds_mode_method_regions_idx;
