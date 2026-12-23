package io.github.kiple03.geoquiz.round;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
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

  /** The longest typed answer kept; longer than any country or capital name. */
  static final int MAX_TYPED = 100;

  /**
   * A finished round. No score and no right/wrong per answer: the server works those out.
   *
   * @param id chosen by the client (a random UUID per round); sending it again saves nothing new
   * @param method the answer method (ADR 0022), one the mode offers ({@link GameModes})
   * @param territories whether the round also asked about territories (ADR 0027); without them it
   *     may ask about none
   */
  record SaveRoundRequest(
      @NotNull UUID id,
      @NotNull @Size(max = 40) String modeId,
      @NotNull @Size(max = 20) String method,
      @NotNull @Size(max = 10) List<@NotNull @Size(max = 40) String> regions,
      @NotNull Boolean territories,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull @Size(min = 1, max = MAX_ANSWERS) List<@NotNull @Valid AnswerRequest> answers) {}

  /**
   * One answer.
   *
   * @param answer a country id; in a type round null when the text named no country (ADR 0022)
   * @param typed the text as typed: required in a type round, refused in the others
   * @param askedAt when the question was shown (ADR 0026): its time runs from here to {@code
   *     answeredAt}
   */
  record AnswerRequest(
      @NotNull @Size(max = 20) String targetId,
      @Size(max = 20) String answer,
      @Size(max = MAX_TYPED) String typed,
      @NotNull Instant askedAt,
      @NotNull Instant answeredAt) {}

  /**
   * A saved round without its answers. {@code id} is the client's id.
   *
   * @param durationMs the round's time (ADR 0026), what bests and boards rank by
   */
  record RoundSummary(
      UUID id,
      String modeId,
      String method,
      List<String> regions,
      boolean territories,
      int score,
      int total,
      Instant startedAt,
      Instant finishedAt,
      long durationMs,
      Instant savedAt) {

    static RoundSummary of(Round round) {
      return new RoundSummary(
          round.clientRoundId(),
          round.modeId(),
          round.answerMethod(),
          round.regions(),
          round.territories(),
          round.score(),
          round.total(),
          round.startedAt(),
          round.finishedAt(),
          round.durationMs(),
          round.savedAt());
    }
  }

  /**
   * The answer of {@code POST /api/rounds}: the round's summary, and where the player now stands on
   * the board it could be on (ADR 0022).
   *
   * @param place null when the round is on no board
   * @param globe what the round changed on the player's globe (ADR 0057); null for a repeat over
   *     the limit
   */
  record SavedRoundResponse(
      @JsonUnwrapped RoundSummary round, BoardPlace place, RoundProgress.Changes globe) {}

  /**
   * A page of rounds.
   *
   * @param next the id to ask for the next page with ({@code ?before=}); null on the last page
   */
  record RoundsPage(List<RoundSummary> rounds, UUID next) {}

  /** The player's best round per mode, answer method, regions and territories setting. */
  record BestsResponse(List<RoundService.SettingsBest> bests) {}
}
