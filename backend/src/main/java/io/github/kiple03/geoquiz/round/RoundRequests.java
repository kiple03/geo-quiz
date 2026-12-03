package io.github.kiple03.geoquiz.round;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Request and response bodies of the round endpoints (ADR 0012). Bean Validation checks the shape;
 * {@link RoundRules} checks the content against the country data.
 */
final class RoundRequests {

  private RoundRequests() {}

  /** More than there are countries, so any honest round fits. */
  static final int MAX_ANSWERS = 300;

  /**
   * A finished round. No score and no right/wrong per answer: the server works those out.
   *
   * @param id chosen by the client (a random UUID per round); sending it again saves nothing new
   */
  record SaveRoundRequest(
      @NotNull UUID id,
      @NotNull @Size(max = 40) String modeId,
      @NotNull @Size(max = 10) List<@NotNull @Size(max = 40) String> regions,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull @Size(min = 1, max = MAX_ANSWERS) List<@NotNull @Valid AnswerRequest> answers) {}

  record AnswerRequest(
      @NotNull @Size(max = 20) String targetId,
      @NotNull @Size(max = 20) String answer,
      @NotNull Instant answeredAt) {}

  /** A saved round without its answers. {@code id} is the client's id. */
  record RoundSummary(
      UUID id,
      String modeId,
      List<String> regions,
      int score,
      int total,
      Instant startedAt,
      Instant finishedAt,
      Instant savedAt) {

    static RoundSummary of(Round round) {
      return new RoundSummary(
          round.clientRoundId(),
          round.modeId(),
          round.regions(),
          round.score(),
          round.total(),
          round.startedAt(),
          round.finishedAt(),
          round.savedAt());
    }
  }

  /**
   * A page of rounds.
   *
   * @param next the id to ask for the next page with ({@code ?before=}); null on the last page
   */
  record RoundsPage(List<RoundSummary> rounds, UUID next) {}

  /** The player's best round per mode. */
  record BestsResponse(List<RoundService.ModeBest> bests) {}
}
