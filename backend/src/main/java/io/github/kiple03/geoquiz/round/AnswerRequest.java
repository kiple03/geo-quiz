package io.github.kiple03.geoquiz.round;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/**
 * One answer of a finished round, as the client sends it.
 *
 * @param answer a country id; null when typed text named no country (ADR 0022)
 * @param typed the text as typed: required for a typed answer, refused for the others
 * @param askedAt when the question was shown (ADR 0026): its time runs from here to {@code
 *     answeredAt}
 */
public record AnswerRequest(
    @NotNull @Size(max = 20) String targetId,
    @Size(max = 20) String answer,
    @Size(max = MAX_TYPED) String typed,
    @NotNull Instant askedAt,
    @NotNull Instant answeredAt) {

  /** The longest typed answer kept; longer than any country or capital name. */
  static final int MAX_TYPED = 100;

  /**
   * The rule of every mode in {@link GameModes}: right exactly when it is the country asked. A
   * typed answer that named no country (null) is wrong (ADR 0022).
   */
  public boolean isCorrect() {
    return targetId.equals(answer);
  }
}
