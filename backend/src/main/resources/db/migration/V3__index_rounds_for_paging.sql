-- A player's rounds are paged by (saved_at, id), newest first (GET /api/rounds/mine?before=):
-- with id in the index, a page is an index range scan of one page of rows instead of a
-- sort of all the player's rounds. It replaces the index without id.
CREATE INDEX rounds_user_saved_id_idx ON rounds (user_id, saved_at DESC, id DESC);

DROP INDEX rounds_user_saved_idx;
