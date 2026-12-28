package io.github.kiple03.geoquiz.area;

import io.github.kiple03.geoquiz.round.AnswerRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Request and response bodies of the endpoints of "States and counties" (ADR 0069). Bean Validation
 * checks the shape; {@link AreaRules} checks the content against the counties and states.
 */
final class AreaRequests {

  private AreaRequests() {}

  /** More than any country has, so any honest map fits. */
  static final int MAX_PLACES = 60;

  /**
   * A finished round of finding. No score or time: the server works them out from the answers.
   *
   * @param id chosen by the client (a random UUID per round); sending it again saves nothing new
   * @param country "no" or "us"
   */
  record SaveFindRequest(
      @NotNull UUID id,
      @NotNull @Size(max = 10) String country,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull @Size(max = MAX_PLACES) List<@NotNull @Valid AnswerRequest> answers) {}

  /**
   * A finished map of Fill the map. No total: the server works it out from the country.
   *
   * @param durationMs the playing time, time away left out
   * @param found the places found, in order, each with when it was found
   */
  record SaveFillRequest(
      @NotNull UUID id,
      @NotNull @Size(max = 10) String country,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull Long durationMs,
      @NotNull @Size(max = MAX_PLACES) List<@NotNull @Valid FoundRequest> found) {}

  /**
   * A county or state found.
   *
   * @param atMs when, in ms of playing time since the clock started
   */
  record FoundRequest(@NotNull @Size(max = 20) String id, @NotNull Long atMs) {}

  /**
   * A saved game. {@code id} is the client's id.
   *
   * @param game "find" or "fill"
   * @param score right answers, or places found
   */
  record AreaSummary(
      UUID id,
      String country,
      String game,
      int score,
      int total,
      long durationMs,
      Instant startedAt,
      Instant finishedAt,
      Instant savedAt) {}

  /**
   * A player's place on a country's leaderboard.
   *
   * @param rank shared by players with as many right and the same time in tenths
   * @param players how many are on it
   * @param thisRound whether the round just saved is the player's entry (else an earlier one is)
   */
  record AreaPlace(int rank, int players, boolean thisRound) {}

  /**
   * The answer to saving a game.
   *
   * @param place on the leaderboard; null for a map, which is on none, and a round too fast for it
   */
  record SavedAreaResponse(AreaSummary result, AreaPlace place) {}

  /** A page of games; {@code next} for {@code ?before=}, null on the last page. */
  record AreaPage(List<AreaSummary> results, UUID next) {}

  /**
   * The best of one country and game.
   *
   * @param played how many the player saved
   * @param full how many of them had everything
   */
  record AreaBest(String country, String game, int played, int full, AreaSummary best) {}

  record AreaBestsResponse(List<AreaBest> bests) {}

  /** One entry on a leaderboard, in the shape of Fill the map's: {@code found} is right answers. */
  record AreaEntry(
      int rank, String username, int found, int total, long durationMs, Instant savedAt) {}

  /**
   * A country's leaderboard.
   *
   * @param entries the top {@link AreaService#TOP}, best first
   * @param you the logged-in player's entry when on it but not in {@code entries}
   * @param players how many are on it
   */
  record AreaBoard(List<AreaEntry> entries, AreaEntry you, int players) {}

  /** The rank a game would have; null when too fast to be ranked, and for a map. */
  record WouldBe(Integer rank) {}
}
