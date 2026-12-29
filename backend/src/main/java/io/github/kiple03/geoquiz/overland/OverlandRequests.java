package io.github.kiple03.geoquiz.overland;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** What the API of Overland (ADR 0080) takes and answers. */
final class OverlandRequests {

  /** More than there are countries, as one that didn't border can be named again. */
  private static final int MOST_NAMED = 1000;

  private OverlandRequests() {}

  /**
   * A journey that arrived.
   *
   * @param from the id of the country it starts in
   * @param named the ids of every country named, in order, also those that didn't border
   * @param shown how many of them were shown to the player, each for one extra
   */
  record SaveJourneyRequest(
      @NotNull String length,
      @NotNull String from,
      @NotNull String to,
      @NotNull @Size(min = 1, max = MOST_NAMED) List<@NotNull String> named,
      @PositiveOrZero int shown,
      @Positive long durationMs) {}

  /**
   * @param extra how many countries more than a perfect route were named
   */
  record JourneyBest(String length, int extra, long durationMs, Instant savedAt) {}

  record JourneyBestsResponse(List<JourneyBest> bests) {}
}
