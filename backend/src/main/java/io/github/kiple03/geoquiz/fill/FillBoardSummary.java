package io.github.kiple03.geoquiz.fill;

import java.time.Instant;
import java.util.List;

/**
 * One of Fill the map's boards on the leaderboards' first page (ADR 0056).
 *
 * @param region null for the whole world
 * @param players how many players are on it
 * @param top the first three, best first
 * @param yourRank null when logged out or not on it (a hidden player is not on it)
 */
public record FillBoardSummary(
    String region, boolean hard, int players, List<Entry> top, Integer yourRank) {

  /** A player's best game on it, like {@link FillRequests.FillEntry}. */
  public record Entry(
      int rank, String username, int found, int total, long durationMs, Instant savedAt) {}
}
