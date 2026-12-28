package io.github.kiple03.geoquiz.area;

import io.github.kiple03.geoquiz.area.AreaRequests.FoundRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFindRequest;
import io.github.kiple03.geoquiz.fill.FillRules;
import io.github.kiple03.geoquiz.round.AnswerChecks;
import io.github.kiple03.geoquiz.round.AnswerRequest;
import io.github.kiple03.geoquiz.round.GameDates;
import java.time.Clock;
import java.time.Duration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * What a saved game of "States and counties" must be (ADR 0069): the rules of the countries' rounds
 * ({@link AnswerChecks}) and maps ({@link FillRules}), on one country's counties or states.
 */
@Component
class AreaRules {

  /** No name can be typed faster, as in Fill the map. */
  static final long MIN_GAP_MS = FillRules.MIN_GAP.toMillis();

  private final AreaData areas;
  private final AnswerChecks checks;
  private final Clock clock;

  AreaRules(AreaData areas, AnswerChecks checks, Clock clock) {
    this.areas = areas;
    this.checks = checks;
    this.clock = clock;
  }

  /** How many counties or states the country has; 0 for one the game doesn't have. */
  int totalIn(String country) {
    return areas.idsOf(country).size();
  }

  /** What is wrong with a round of finding, by field; empty if nothing is. */
  Map<String, String> problems(SaveFindRequest round) {
    Map<String, String> problems = new LinkedHashMap<>();
    Set<String> ids = areas.idsOf(round.country());
    if (ids.isEmpty()) {
      problems.put("country", "is not in the game");
      return problems;
    }
    Set<String> asked = new HashSet<>();
    List<AnswerRequest> answers = round.answers();
    for (int i = 0; i < answers.size(); i++) {
      AnswerRequest answer = answers.get(i);
      String field = "answers[" + i + "].";
      if (!ids.contains(answer.targetId())) {
        problems.put(field + "targetId", "is not a place in the country");
      } else if (!asked.add(answer.targetId())) {
        problems.put(field + "targetId", "is asked twice");
      }
      if (answer.answer() == null) {
        problems.put(field + "answer", "is required");
      } else if (!ids.contains(answer.answer())) {
        problems.put(field + "answer", "is not a place in the country");
      }
      if (answer.typed() != null) problems.put(field + "typed", "is only for typed answers");
    }
    // With none asked twice: every place in the country once.
    if (answers.size() != ids.size()) problems.put("answers", "must ask every place once");
    checks.checkTimes(round.startedAt(), round.finishedAt(), answers, problems);
    return problems;
  }

  /** What is wrong with a map, by field; empty if nothing is. */
  Map<String, String> problems(SaveFillRequest game) {
    Map<String, String> problems = new LinkedHashMap<>();
    Set<String> ids = areas.idsOf(game.country());
    if (ids.isEmpty()) {
      problems.put("country", "is not in the game");
      return problems;
    }
    if (game.finishedAt().isBefore(game.startedAt())) {
      problems.put("finishedAt", "is before startedAt");
    }
    GameDates.check(game.startedAt(), game.finishedAt(), clock.instant(), problems);
    if (game.durationMs() < 0) {
      problems.put("durationMs", "must be 0 or more");
    } else if (Duration.between(game.startedAt(), game.finishedAt())
            .compareTo(Duration.ofMillis(game.durationMs()))
        < 0) {
      problems.put("durationMs", "is longer than the game");
    }
    Set<String> seen = new HashSet<>();
    long last = -MIN_GAP_MS;
    for (int i = 0; i < game.found().size(); i++) {
      FoundRequest found = game.found().get(i);
      String field = "found[" + i + "]";
      if (!ids.contains(found.id())) {
        problems.put(field + ".id", "is not a place in the country");
      } else if (!seen.add(found.id())) {
        problems.put(field + ".id", "is found twice");
      }
      if (found.atMs() < 0 || found.atMs() - last < MIN_GAP_MS) {
        problems.put(field + ".atMs", "is too soon after the one before");
      } else if (found.atMs() > game.durationMs()) {
        problems.put(field + ".atMs", "is after the end of the game");
      }
      last = found.atMs();
    }
    return problems;
  }
}
