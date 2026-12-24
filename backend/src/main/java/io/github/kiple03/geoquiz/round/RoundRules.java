package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.round.RoundRequests.AnswerRequest;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * What the server checks in a round before saving it, and how it scores it (ADR 0012). The request
 * has already passed Bean Validation, so nothing here is null.
 *
 * <p>It can't tell whether the client asked the questions it claims: a modified client can still
 * send a perfect round. These checks keep saved rounds consistent with the country data.
 */
@Component
class RoundRules {

  /** No honest round lasts longer, even with the tab left open for days. */
  static final Duration MAX_LENGTH = Duration.ofDays(7);

  private final CountryData countries;
  private final Clock clock;

  RoundRules(CountryData countries, Clock clock) {
    this.countries = countries;
    this.clock = clock;
  }

  /**
   * The rule of every mode in {@link GameModes}: right exactly when it is the country asked. A
   * typed answer that named no country (null) is wrong (ADR 0022).
   */
  static boolean isCorrect(AnswerRequest answer) {
    return answer.targetId().equals(answer.answer());
  }

  /**
   * What is wrong with the round, by field (as Bean Validation names them, e.g. {@code
   * answers[2].targetId}); empty if it can be saved. One message per field.
   */
  Map<String, String> problems(SaveRoundRequest round) {
    Map<String, String> problems = new LinkedHashMap<>();

    if (!GameModes.IDS.contains(round.modeId())) {
      problems.put("modeId", "is not a known game mode");
    } else if (!GameModes.offers(round.modeId(), round.method())) {
      problems.put("method", "is not an answer method of this game mode");
    }

    Set<String> regions = new HashSet<>();
    for (String region : round.regions()) {
      if (!countries.regions().contains(region)) {
        problems.putIfAbsent("regions", "contains an unknown region");
      } else if (!regions.add(region)) {
        problems.putIfAbsent("regions", "lists a region twice");
      }
    }

    // Which answers a method allows is only checked for a method the mode offers: otherwise the
    // method itself is the problem.
    Boolean typing =
        GameModes.offers(round.modeId(), round.method())
            ? GameModes.TYPE.equals(round.method())
            : null;
    checkAnswers(round.answers(), typing, regions, round.territories(), problems);
    checkTimes(round, problems);
    return problems;
  }

  /**
   * @param typing whether the round was answered by typing; null when its method isn't one its mode
   *     offers, so the answers aren't checked against it
   * @param territories whether the round may ask about territories (ADR 0027); an answer may name
   *     one either way
   */
  private void checkAnswers(
      List<AnswerRequest> answers,
      Boolean typing,
      Set<String> regions,
      boolean territories,
      Map<String, String> problems) {
    Set<String> asked = new HashSet<>();
    for (int i = 0; i < answers.size(); i++) {
      AnswerRequest answer = answers.get(i);
      String field = "answers[" + i + "].";
      String target = answer.targetId();
      if (!countries.exists(target)) {
        problems.put(field + "targetId", "is not a country");
      } else if (!asked.add(target)) {
        problems.put(field + "targetId", "is asked twice");
      } else if (!regions.isEmpty()
          && !regions.contains(countries.regionOf(target).orElseThrow())) {
        problems.put(field + "targetId", "is outside the chosen regions");
      } else if (!territories && countries.isTerritory(target)) {
        problems.put(field + "targetId", "is a territory, not asked in this round");
      }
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
  }

  private void checkTimes(SaveRoundRequest round, Map<String, String> problems) {
    // Each question is asked after the one before was answered (the first after the start),
    // and answered after it was asked (ADR 0026).
    Instant previous = round.startedAt();
    for (int i = 0; i < round.answers().size(); i++) {
      AnswerRequest answer = round.answers().get(i);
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

    Instant finished = round.finishedAt();
    if (finished.isBefore(previous)) {
      problems.put("finishedAt", "is before the last answer");
    } else if (Duration.between(round.startedAt(), finished).compareTo(MAX_LENGTH) > 0) {
      problems.put("finishedAt", "is more than 7 days after the start");
    }
    GameDates.check(round.startedAt(), finished, clock.instant(), problems);
  }
}
