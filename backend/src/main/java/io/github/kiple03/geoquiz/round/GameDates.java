package io.github.kiple03.geoquiz.round;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

/**
 * Which dates a saved round or game may have (ADRs 0012, 0065). Generous, because a client's clock
 * can be wrong, but always within what the database can store.
 */
public final class GameDates {

  /** Where a clock that lost its time starts from; nothing honest is older. */
  static final Instant EARLIEST = Instant.EPOCH;

  /** How far ahead of the server a client's clock may be. */
  static final Duration CLOCK_SLACK = Duration.ofDays(1);

  private GameDates() {}

  /** Adds what is wrong with the dates, by field, leaving problems already found. */
  public static void check(
      Instant startedAt, Instant finishedAt, Instant now, Map<String, String> problems) {
    if (startedAt.isBefore(EARLIEST)) problems.putIfAbsent("startedAt", "is too long ago");
    if (finishedAt.isAfter(now.plus(CLOCK_SLACK))) {
      problems.putIfAbsent("finishedAt", "is in the future");
    }
  }
}
