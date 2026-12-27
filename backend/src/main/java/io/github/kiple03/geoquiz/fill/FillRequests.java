package io.github.kiple03.geoquiz.fill;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Request and response bodies of Fill the map's endpoints (ADR 0047). Bean Validation checks the
 * shape; {@link FillRules} checks the content against the country data.
 */
final class FillRequests {

  private FillRequests() {}

  /** More than there are countries, so any honest game fits. */
  static final int MAX_FOUND = 250;

  /**
   * A finished game. No total: the server works it out from the region.
   *
   * @param id chosen by the client (a random UUID per game); sending it again saves nothing new
   * @param region a {@code Country.region} value, or null for the whole world
   * @param durationMs the playing time, time away left out
   * @param found the countries found, in order, each with when it was found
   */
  record SaveFillRequest(
      @NotNull UUID id,
      @Size(max = 40) String region,
      @NotNull Boolean hard,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull Long durationMs,
      @NotNull @Size(max = MAX_FOUND) List<@NotNull @Valid FoundRequest> found) {}

  /**
   * A country found.
   *
   * @param atMs when, in ms of playing time since the clock started
   */
  record FoundRequest(@NotNull @Size(max = 20) String id, @NotNull Long atMs) {}

  /** A saved game. {@code id} is the client's id. */
  record FillSummary(
      UUID id,
      String region,
      boolean hard,
      int found,
      int total,
      long durationMs,
      Instant startedAt,
      Instant finishedAt,
      Instant savedAt) {}

  /**
   * A player's place on a board.
   *
   * @param rank shared by players with as many countries and the same time in tenths
   * @param players how many are on the board
   */
  record FillPlace(int rank, int players) {}

  /**
   * The answer of {@code POST /api/fill-results}.
   *
   * @param place on the game's board; null for a game that isn't ranked
   */
  record SavedFillResponse(FillSummary result, FillPlace place) {}

  /** A page of games; {@code next} for {@code ?before=}, null on the last page. */
  record FillPage(List<FillSummary> results, UUID next) {}

  /**
   * The best game for one region and hard setting.
   *
   * @param played how many games the player saved with these settings
   * @param full how many of them filled the whole map
   */
  record FillBest(String region, boolean hard, int played, int full, FillSummary best) {}

  record FillBestsResponse(List<FillBest> bests) {}

  /**
   * One entry on a board.
   *
   * @param rank shared by players with as many countries and the same time in tenths (as shown)
   */
  record FillEntry(
      int rank, String username, int found, int total, long durationMs, Instant savedAt) {}

  /**
   * The board of a region (or the whole world) and hard setting (ADR 0054).
   *
   * @param entries the top {@link FillService#TOP}, best first
   * @param you the logged-in player's entry when on the board but not in {@code entries}
   * @param players how many are on the board
   */
  record FillBoard(List<FillEntry> entries, FillEntry you, int players) {}

  /**
   * The player's rank on one board.
   *
   * @param region null for the whole world
   */
  record RegionRank(String region, int rank) {}

  /** The player's rank on each board, normal or hard, they are on (ADR 0063). */
  record FillRanks(List<RegionRank> ranks) {}

  /** The rank a game would have; null when too fast to be ranked. */
  record WouldBe(Integer rank) {}
}
