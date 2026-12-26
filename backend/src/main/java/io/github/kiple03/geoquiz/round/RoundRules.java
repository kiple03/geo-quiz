package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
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

  private final CountryData countries;
  private final AnswerChecks checks;

  RoundRules(CountryData countries, AnswerChecks checks) {
    this.countries = countries;
    this.checks = checks;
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
    checks.checkTimes(round.startedAt(), round.finishedAt(), round.answers(), problems);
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
      checks.checkAnswer(i, answer, typing, problems);
    }
  }
}
