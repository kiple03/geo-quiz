package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.round.RoundRequests.AnswerRequest;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The checks on a round before it is saved (ADR 0012), without Spring or a database. */
class RoundRulesTests {

  private static final Instant NOW = Instant.parse("2026-12-03T12:00:00Z");
  private static final Instant START = NOW.minus(Duration.ofMinutes(5));

  private final RoundRules rules =
      new RoundRules(
          new CountryData(
              Map.of("FRA", "Europe", "DEU", "Europe", "KEN", "Africa", "BRA", "Americas")),
          Clock.fixed(NOW, ZoneOffset.UTC));

  private static AnswerRequest answer(String target, String answer, int second) {
    return new AnswerRequest(target, answer, START.plusSeconds(second));
  }

  private static SaveRoundRequest round(List<String> regions, List<AnswerRequest> answers) {
    return new SaveRoundRequest(
        UUID.randomUUID(), "map-click", regions, START, START.plusSeconds(60), answers);
  }

  private static SaveRoundRequest valid() {
    return round(List.of(), List.of(answer("FRA", "FRA", 10), answer("KEN", "BRA", 20)));
  }

  @Test
  void aHonestRoundHasNoProblems() {
    assertThat(rules.problems(valid())).isEmpty();
  }

  @Test
  void anAnswerIsRightExactlyWhenItIsTheCountryAsked() {
    assertThat(RoundRules.isCorrect(answer("FRA", "FRA", 1))).isTrue();
    assertThat(RoundRules.isCorrect(answer("FRA", "DEU", 1))).isFalse();
  }

  @Test
  void unknownModesAreRefused() {
    SaveRoundRequest r = valid();
    SaveRoundRequest unknown =
        new SaveRoundRequest(
            r.id(), "type-the-name", r.regions(), r.startedAt(), r.finishedAt(), r.answers());
    assertThat(rules.problems(unknown)).containsOnlyKeys("modeId");
  }

  @Test
  void everyKnownModeIsAccepted() {
    SaveRoundRequest r = valid();
    for (String mode : GameModes.IDS) {
      SaveRoundRequest withMode =
          new SaveRoundRequest(
              r.id(), mode, r.regions(), r.startedAt(), r.finishedAt(), r.answers());
      assertThat(rules.problems(withMode)).as(mode).isEmpty();
    }
  }

  @Test
  void regionsMustBeKnownAndListedOnce() {
    List<AnswerRequest> answers = List.of(answer("FRA", "FRA", 10));
    assertThat(rules.problems(round(List.of("Europe", "Atlantis"), answers)))
        .containsExactly(Map.entry("regions", "contains an unknown region"));
    assertThat(rules.problems(round(List.of("Europe", "Europe"), answers)))
        .containsExactly(Map.entry("regions", "lists a region twice"));
  }

  @Test
  void countriesAskedMustBeInTheChosenRegions() {
    SaveRoundRequest r =
        round(List.of("Europe"), List.of(answer("FRA", "FRA", 10), answer("KEN", "KEN", 20)));
    assertThat(rules.problems(r))
        .containsExactly(Map.entry("answers[1].targetId", "is outside the chosen regions"));
  }

  @Test
  void targetsAndAnswersMustBeCountries() {
    SaveRoundRequest r =
        round(List.of(), List.of(answer("XXX", "FRA", 10), answer("DEU", "YYY", 20)));
    assertThat(rules.problems(r))
        .containsOnly(
            Map.entry("answers[0].targetId", "is not a country"),
            Map.entry("answers[1].answer", "is not a country"));
  }

  @Test
  void aCountryIsAskedOnlyOnce() {
    SaveRoundRequest r =
        round(List.of(), List.of(answer("FRA", "FRA", 10), answer("FRA", "FRA", 20)));
    assertThat(rules.problems(r))
        .containsExactly(Map.entry("answers[1].targetId", "is asked twice"));
  }

  @Test
  void answersMustBeInOrderWithinTheRound() {
    SaveRoundRequest beforeStart = round(List.of(), List.of(answer("FRA", "FRA", -1)));
    assertThat(rules.problems(beforeStart))
        .containsExactly(Map.entry("answers[0].answeredAt", "is before the round started"));

    SaveRoundRequest outOfOrder =
        round(List.of(), List.of(answer("FRA", "FRA", 20), answer("DEU", "DEU", 10)));
    assertThat(rules.problems(outOfOrder))
        .containsExactly(Map.entry("answers[1].answeredAt", "is before the previous answer"));

    SaveRoundRequest afterFinish = round(List.of(), List.of(answer("FRA", "FRA", 61)));
    assertThat(rules.problems(afterFinish))
        .containsExactly(Map.entry("finishedAt", "is before the last answer"));
  }

  @Test
  void aRoundMayNotLastMoreThanAWeekNorFinishFarInTheFuture() {
    List<AnswerRequest> answers = List.of(answer("FRA", "FRA", 10));
    SaveRoundRequest tooLong =
        new SaveRoundRequest(
            UUID.randomUUID(),
            "map-click",
            List.of(),
            START,
            START.plus(RoundRules.MAX_LENGTH).plusSeconds(1),
            answers);
    assertThat(rules.problems(tooLong)).containsOnlyKeys("finishedAt");

    Instant aheadStart = NOW.plus(Duration.ofDays(2));
    SaveRoundRequest future =
        new SaveRoundRequest(
            UUID.randomUUID(),
            "map-click",
            List.of(),
            aheadStart,
            aheadStart.plusSeconds(60),
            List.of(new AnswerRequest("FRA", "FRA", aheadStart.plusSeconds(10))));
    assertThat(rules.problems(future)).containsExactly(Map.entry("finishedAt", "is in the future"));
  }

  /** A client clock a few hours ahead must not stop saving. */
  @Test
  void aClientClockSomeHoursAheadIsAccepted() {
    Instant aheadStart = NOW.plus(Duration.ofHours(3));
    SaveRoundRequest ahead =
        new SaveRoundRequest(
            UUID.randomUUID(),
            "map-click",
            List.of(),
            aheadStart,
            aheadStart.plusSeconds(60),
            List.of(new AnswerRequest("FRA", "FRA", aheadStart.plusSeconds(10))));
    assertThat(rules.problems(ahead)).isEmpty();
  }
}
