-- Leaderboards (ADR 0014). A hidden player is on no board; set by hand, e.g.
--   UPDATE users SET hidden_from_leaderboards = true WHERE lower(username) = lower('...');
ALTER TABLE users ADD COLUMN hidden_from_leaderboards boolean NOT NULL DEFAULT false;

-- A board reads the rounds of one mode and one region choice (none, or one region).
CREATE INDEX rounds_mode_regions_idx ON rounds (mode_id, regions);
