package io.github.kiple03.geoquiz.round;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * What the server checks in the answers of any round, a game's (ADR 0012) or the Daily voyage's
 * (ADR 0068). Problems are added by field, as Bean Validation names them ({@code
 * answers[2].typed}). The request has already passed Bean Validation.
 */
@Component
public class AnswerChecks {

  /** No honest round lasts longer, even with the tab left open for days. */
  static final Duration MAX_LENGTH = Duration.ofDays(7);

  private final CountryData countries;
  private final Clock clock;

  AnswerChecks(CountryData countries, Clock clock) {
    this.countries = countries;
    this.clock = clock;
  }

  /**
   * Checks what was answered to question {@code index}.
   *
   * @param typing whether it was answered by typing; null when that isn't known, so it isn't
   *     checked against it
   */
  public void checkAnswer(
      int index, AnswerRequest answer, Boolean typing, Map<String, String> problems) {
    String field = "answers[" + index + "].";
    if (answer.answer() == null) {
      // Typed text that named no country; any other method always answers with a country.
      if (Boolean.FALSE.equals(typing)) problems.put(field + "answer", "is required");
    } else if (!countries.exists(answer.answer())) {
      problems.put(field + "answer", "is not a country");
    }
    if (Boolean.TRUE.equals(typing) && answer.typed() == null) {
      problems.put(field + "typed", "is required when typing");
    } else if (Boolean.FALSE.equals(typing) && answer.typed() != null) {
      problems.put(field + "typed", "is only for typed answers");
    } else if (answer.typed() != null && answer.typed().indexOf('\0') >= 0) {
      // PostgreSQL can't store it in a text.
      problems.put(field + "typed", "has a character that can't be saved");
    }
  }

  /** Each question is asked after the one before was answered, and answered after that. */
  public void checkTimes(
      Instant startedAt,
      Instant finishedAt,
      List<AnswerRequest> answers,
      Map<String, String> problems) {
    // The first is asked after the start (ADR 0026).
    Instant previous = startedAt;
    for (int i = 0; i < answers.size(); i++) {
      AnswerRequest answer = answers.get(i);
      String field = "answers[" + i + "].";
      if (answer.askedAt().isBefore(previous)) {
        problems.put(
            field + "askedAt",
            i == 0 ? "is before the round started" : "is before the previous answer");
      }
      if (answer.answeredAt().isBefore(answer.askedAt())) {
        problems.put(field + "answeredAt", "is before the question was asked");
      }
      previous = answer.answeredAt();
    }

    if (finishedAt.isBefore(previous)) {
      problems.put("finishedAt", "is before the last answer");
    } else if (Duration.between(startedAt, finishedAt).compareTo(MAX_LENGTH) > 0) {
      problems.put("finishedAt", "is more than 7 days after the start");
    }
    GameDates.check(startedAt, finishedAt, clock.instant(), problems);
  }
}
