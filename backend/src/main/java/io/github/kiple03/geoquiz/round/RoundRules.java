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
import org.springframework.beans.factory.annotation.Autowired;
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

  /** How far ahead of the server a client's clock may be. */
  static final Duration CLOCK_SLACK = Duration.ofDays(1);

  private final CountryData countries;
  private final Clock clock;

  @Autowired
  RoundRules(CountryData countries) {
    this(countries, Clock.systemUTC());
  }

  RoundRules(CountryData countries, Clock clock) {
    this.countries = countries;
    this.clock = clock;
  }

  /** The rule of every mode in {@link GameModes}: right exactly when it is the country asked. */
  static boolean isCorrect(AnswerRequest answer) {
    return answer.answer().equals(answer.targetId());
  }

  /**
   * What is wrong with the round, by field (as Bean Validation names them, e.g. {@code
   * answers[2].targetId}); empty if it can be saved. One message per field.
   */
  Map<String, String> problems(SaveRoundRequest round) {
    Map<String, String> problems = new LinkedHashMap<>();

    if (!GameModes.IDS.contains(round.modeId())) {
      problems.put("modeId", "is not a known game mode");
    }

    Set<String> regions = new HashSet<>();
    for (String region : round.regions()) {
      if (!countries.regions().contains(region)) {
        problems.putIfAbsent("regions", "contains an unknown region");
      } else if (!regions.add(region)) {
        problems.putIfAbsent("regions", "lists a region twice");
      }
    }

    checkAnswers(round.answers(), regions, problems);
    checkTimes(round, problems);
    return problems;
  }

  private void checkAnswers(
      List<AnswerRequest> answers, Set<String> regions, Map<String, String> problems) {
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
      }
      if (!countries.exists(answer.answer())) {
        problems.put(field + "answer", "is not a country");
      }
    }
  }

  private void checkTimes(SaveRoundRequest round, Map<String, String> problems) {
    Instant previous = round.startedAt();
    for (int i = 0; i < round.answers().size(); i++) {
      Instant answeredAt = round.answers().get(i).answeredAt();
      if (answeredAt.isBefore(previous)) {
        problems.put(
            "answers[" + i + "].answeredAt",
            i == 0 ? "is before the round started" : "is before the previous answer");
      }
      previous = answeredAt;
    }

    Instant finished = round.finishedAt();
    if (finished.isBefore(previous)) {
      problems.put("finishedAt", "is before the last answer");
    } else if (Duration.between(round.startedAt(), finished).compareTo(MAX_LENGTH) > 0) {
      problems.put("finishedAt", "is more than 7 days after the start");
    } else if (finished.isAfter(clock.instant().plus(CLOCK_SLACK))) {
      problems.put("finishedAt", "is in the future");
    }
  }
}
