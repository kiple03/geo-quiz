-- Find the city (ADR 0078): a best is the most found, then the fewest tries, then the fewest km.
-- Saved before this only while the game was tested, and without its tries: such a best counts as
-- having used them all, so the next round as good takes its place.
ALTER TABLE city_bests
    ADD COLUMN tries integer NOT NULL DEFAULT 30,
    ADD CONSTRAINT city_bests_tries CHECK (tries BETWEEN 10 AND 30);
ALTER TABLE city_bests ALTER COLUMN tries DROP DEFAULT;
COMMENT ON COLUMN city_bests.km IS 'How far off the last guess for each city was, added up';
