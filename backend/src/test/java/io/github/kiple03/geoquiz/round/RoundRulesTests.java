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
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The checks on a round before it is saved (ADR 0012, 0022), without Spring or a database. */
class RoundRulesTests {

  private static final Instant NOW = Instant.parse("2026-12-03T12:00:00Z");
  private static final Instant START = NOW.minus(Duration.ofMinutes(5));

  private final RoundRules rules =
      new RoundRules(
          new CountryData(
              Map.of("FRA", "Europe", "DEU", "Europe", "KEN", "Africa", "BRA", "Americas")),
          Clock.fixed(NOW, ZoneOffset.UTC));

  /** An answer at {@code second}, to a question asked a second before. */
  private static AnswerRequest answer(String target, String answer, int second) {
    return new AnswerRequest(
        target, answer, null, START.plusSeconds(second - 1), START.plusSeconds(second));
  }

  private static AnswerRequest typed(String target, String answer, String typed, int second) {
    return new AnswerRequest(
        target, answer, typed, START.plusSeconds(second - 1), START.plusSeconds(second));
  }

  /** {@code r} with another mode and method. */
  private static SaveRoundRequest as(SaveRoundRequest r, String modeId, String method) {
    return new SaveRoundRequest(
        r.id(),
        modeId,
        method,
        r.regions(),
        r.territories(),
        r.startedAt(),
        r.finishedAt(),
        r.answers());
  }

  private static SaveRoundRequest round(List<String> regions, List<AnswerRequest> answers) {
    return new SaveRoundRequest(
        UUID.randomUUID(),
        "map-click",
        "click",
        regions,
        false,
        START,
        START.plusSeconds(60),
        answers);
  }

  private static SaveRoundRequest valid() {
    return round(List.of(), List.of(answer("FRA", "FRA", 10), answer("KEN", "BRA", 20)));
  }

  @Test
  void aHonestRoundHasNoProblems() {
    assertThat(rules.problems(valid())).isEmpty();
  }

  /** A round without territories never asks about one, though an answer may name one (ADR 0027). */
  @Test
  void aRoundAsksAboutTerritoriesOnlyWhenItSaysSo() {
    RoundRules withGreenland =
        new RoundRules(
            new CountryData(
                Map.of("FRA", "Europe", "GRL", "Americas", "BRA", "Americas"), Set.of("GRL")),
            Clock.fixed(NOW, ZoneOffset.UTC));
    SaveRoundRequest countriesOnly =
        round(List.of(), List.of(answer("FRA", "GRL", 10), answer("GRL", "BRA", 20)));
    SaveRoundRequest withTerritories =
        new SaveRoundRequest(
            countriesOnly.id(),
            "map-click",
            "click",
            List.of(),
            true,
            countriesOnly.startedAt(),
            countriesOnly.finishedAt(),
            countriesOnly.answers());

    assertThat(withGreenland.problems(countriesOnly))
        .containsExactly(
            Map.entry("answers[1].targetId", "is a territory, not asked in this round"));
    assertThat(withGreenland.problems(withTerritories)).isEmpty();
  }

  @Test
  void anAnswerIsRightExactlyWhenItIsTheCountryAsked() {
    assertThat(RoundRules.isCorrect(answer("FRA", "FRA", 1))).isTrue();
    assertThat(RoundRules.isCorrect(answer("FRA", "DEU", 1))).isFalse();
    // Typed text that named no country.
    assertThat(RoundRules.isCorrect(typed("FRA", null, "Frnace", 1))).isFalse();
  }

  @Test
  void unknownModesAreRefused() {
    assertThat(rules.problems(as(valid(), "type-the-name", "type"))).containsOnlyKeys("modeId");
  }

  @Test
  void everyKnownModeIsAcceptedWithItsDefaultMethod() {
    for (String mode : GameModes.IDS) {
      String method = GameModes.METHODS.get(mode).getFirst();
      assertThat(rules.problems(as(valid(), mode, method))).as(mode).isEmpty();
    }
  }

  @Test
  void theMethodMustBeOneTheModeOffers() {
    assertThat(rules.problems(as(valid(), "flag-pick", "type")))
        .containsExactly(Map.entry("method", "is not an answer method of this game mode"));
    assertThat(rules.problems(as(valid(), "capital", "click"))).containsOnlyKeys("method");
    assertThat(rules.problems(as(valid(), "map-click", "shout"))).containsOnlyKeys("method");
  }

  @Test
  void aTypedRoundMayAnswerNoCountryButKeepsEveryText() {
    SaveRoundRequest typedRound =
        as(
            round(
                List.of(),
                List.of(typed("FRA", "FRA", "france ", 10), typed("KEN", null, "Kenia", 20))),
            "capital-country",
            "type");
    assertThat(rules.problems(typedRound)).isEmpty();

    SaveRoundRequest noText =
        as(round(List.of(), List.of(answer("FRA", "FRA", 10))), "flag-name", "type");
    assertThat(rules.problems(noText))
        .containsExactly(Map.entry("answers[0].typed", "is required when typing"));
  }

  @Test
  void onlyATypedRoundHasTextOrNoCountry() {
    SaveRoundRequest r =
        round(List.of(), List.of(typed("FRA", "FRA", "France", 10), answer("KEN", null, 20)));
    assertThat(rules.problems(r))
        .containsOnly(
            Map.entry("answers[0].typed", "is only for typed answers"),
            Map.entry("answers[1].answer", "is required"));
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
    SaveRoundRequest beforeStart = round(List.of(), List.of(answer("FRA", "FRA", 0)));
    assertThat(rules.problems(beforeStart))
        .containsExactly(Map.entry("answers[0].askedAt", "is before the round started"));

    SaveRoundRequest outOfOrder =
        round(List.of(), List.of(answer("FRA", "FRA", 20), answer("DEU", "DEU", 10)));
    assertThat(rules.problems(outOfOrder))
        .containsExactly(Map.entry("answers[1].askedAt", "is before the previous answer"));

    // Asked when the one before was answered: fine.
    SaveRoundRequest backToBack =
        round(
            List.of(),
            List.of(
                answer("FRA", "FRA", 10),
                new AnswerRequest(
                    "DEU", "DEU", null, START.plusSeconds(10), START.plusSeconds(12))));
    assertThat(rules.problems(backToBack)).isEmpty();

    SaveRoundRequest answeredBeforeAsked =
        round(
            List.of(),
            List.of(
                new AnswerRequest(
                    "FRA", "FRA", null, START.plusSeconds(10), START.plusSeconds(9))));
    assertThat(rules.problems(answeredBeforeAsked))
        .containsExactly(Map.entry("answers[0].answeredAt", "is before the question was asked"));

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
            "click",
            List.of(),
            false,
            START,
            START.plus(RoundRules.MAX_LENGTH).plusSeconds(1),
            answers);
    assertThat(rules.problems(tooLong)).containsOnlyKeys("finishedAt");

    Instant aheadStart = NOW.plus(Duration.ofDays(2));
    SaveRoundRequest future =
        new SaveRoundRequest(
            UUID.randomUUID(),
            "map-click",
            "click",
            List.of(),
            false,
            aheadStart,
            aheadStart.plusSeconds(60),
            List.of(
                new AnswerRequest(
                    "FRA", "FRA", null, aheadStart.plusSeconds(5), aheadStart.plusSeconds(10))));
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
            "click",
            List.of(),
            false,
            aheadStart,
            aheadStart.plusSeconds(60),
            List.of(
                new AnswerRequest(
                    "FRA", "FRA", null, aheadStart.plusSeconds(5), aheadStart.plusSeconds(10))));
    assertThat(rules.problems(ahead)).isEmpty();
  }

  /** Dates the database can't store, in an order that is otherwise right. */
  @Test
  void aRoundFromLongAgoIsRefused() {
    assertThat(rules.problems(startedAt(Instant.parse("-5000-01-01T00:00:00Z"))))
        .containsExactly(Map.entry("startedAt", "is too long ago"));
    assertThat(rules.problems(startedAt(Instant.EPOCH))).isEmpty();
  }

  private static SaveRoundRequest startedAt(Instant start) {
    return new SaveRoundRequest(
        UUID.randomUUID(),
        "map-click",
        "click",
        List.of(),
        false,
        start,
        start.plusSeconds(60),
        List.of(
            new AnswerRequest("FRA", "FRA", null, start.plusSeconds(5), start.plusSeconds(10))));
  }

  @Test
  void aTypedAnswerTheDatabaseCantStoreIsRefused() {
    SaveRoundRequest round =
        as(round(List.of(), List.of(typed("FRA", null, "Fra\0nce", 10))), "map-click", "type");
    assertThat(rules.problems(round))
        .containsEntry("answers[0].typed", "has a character that can't be saved");
  }
}
