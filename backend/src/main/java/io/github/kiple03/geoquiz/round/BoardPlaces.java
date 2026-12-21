package io.github.kiple03.geoquiz.round;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Works out a saved round's place on its leaderboard (ADR 0022). Implemented by the leaderboards,
 * which know which rounds count; an interface so this package doesn't depend on them.
 */
public interface BoardPlaces {

  /** A saved round, as much of it as decides its board. */
  record SavedRound(
      long userId,
      UUID roundId,
      String modeId,
      String method,
      List<String> regions,
      boolean territories,
      int total,
      Duration time) {}

  /**
   * Whether the round could be on a board: one region at most, no territories (ADR 0046), the
   * board's question count, not faster than the floor. Only such a round's place costs a board
   * query.
   */
  boolean couldBeOnABoard(SavedRound round);

  /**
   * Where the round's player now stands on the board the round could be on; empty when the round is
   * on no board (several regions, territories, another question count, faster than the floor). A
   * hidden player gets the place they would have (ADR 0014: they are not told).
   */
  Optional<BoardPlace> placeOf(SavedRound round);
}
