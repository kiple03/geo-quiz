package io.github.kiple03.geoquiz.fill;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.fill.FillRequests.FoundRequest;
import io.github.kiple03.geoquiz.fill.FillRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.round.CountryData;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The checks on a game of Fill the map before it is saved (ADR 0047), on the real data. */
class FillRulesTests {

  private static final Instant START = Instant.parse("2026-12-21T10:00:00Z");

  private final FillRules rules =
      new FillRules(
          new CountryData(), Clock.fixed(START.plus(Duration.ofHours(1)), ZoneOffset.UTC));

  /** A game found in this order, a second apart, lasting a minute. */
  private static SaveFillRequest game(String region, String... ids) {
    List<FoundRequest> found = new ArrayList<>();
    for (int i = 0; i < ids.length; i++) found.add(new FoundRequest(ids[i], 1000L * (i + 1)));
    return new SaveFillRequest(
        UUID.randomUUID(), region, false, START, START.plusSeconds(60), 60_000L, found);
  }

  @Test
  void countsTheCountriesOfAnArea() {
    assertThat(rules.totalIn(null)).isEqualTo(197);
    assertThat(rules.totalIn("Africa")).isEqualTo(54);
    assertThat(rules.totalIn("Americas")).isEqualTo(35);
    assertThat(rules.totalIn("Asia")).isEqualTo(48);
    assertThat(rules.totalIn("Europe")).isEqualTo(46);
    assertThat(rules.totalIn("Oceania")).isEqualTo(14);
    assertThat(rules.totalIn("Atlantis")).isZero();
  }

  @Test
  void acceptsAnHonestGame() {
    assertThat(rules.problems(game(null, "NOR", "FRA", "BRA"))).isEmpty();
    assertThat(rules.problems(game("Europe", "NOR", "FRA"))).isEmpty();
    assertThat(rules.problems(game(null))).isEmpty();
  }

  @Test
  void refusesUnknownCountriesTerritoriesAndOnesFoundTwice() {
    assertThat(rules.problems(game(null, "NOR", "XXX")))
        .containsEntry("found[1].id", "is not a known country");
    assertThat(rules.problems(game(null, "GRL"))).containsEntry("found[0].id", "is a territory");
    assertThat(rules.problems(game(null, "NOR", "NOR")))
        .containsEntry("found[1].id", "is found twice");
  }

  @Test
  void refusesCountriesOutsideTheRegion() {
    assertThat(rules.problems(game("Europe", "NOR", "BRA")))
        .containsEntry("found[1].id", "is not in the region");
    assertThat(rules.problems(game("Atlantis"))).containsEntry("region", "is not a region");
  }

  @Test
  void refusesTimesThatCantBe() {
    SaveFillRequest tooFast =
        new SaveFillRequest(
            UUID.randomUUID(),
            null,
            false,
            START,
            START.plusSeconds(60),
            60_000L,
            List.of(new FoundRequest("NOR", 1000L), new FoundRequest("FRA", 1100L)));
    assertThat(rules.problems(tooFast))
        .containsEntry("found[1].atMs", "is too soon after the one before");

    SaveFillRequest afterTheEnd =
        new SaveFillRequest(
            UUID.randomUUID(),
            null,
            false,
            START,
            START.plusSeconds(60),
            2000L,
            List.of(new FoundRequest("NOR", 3000L)));
    assertThat(rules.problems(afterTheEnd))
        .containsEntry("found[0].atMs", "is after the end of the game");

    SaveFillRequest longerThanTheGame =
        new SaveFillRequest(
            UUID.randomUUID(), null, false, START, START.plusSeconds(10), 20_000L, List.of());
    assertThat(rules.problems(longerThanTheGame))
        .containsEntry("durationMs", "is longer than the game");
  }

  /** Dates no clock gives, up to the furthest an {@link Instant} can hold, are never an error. */
  @Test
  void refusesDatesThatCantBe() {
    assertThat(rules.problems(from(Instant.parse("2999-01-01T00:00:00Z"))))
        .containsExactly(Map.entry("finishedAt", "is in the future"));
    assertThat(rules.problems(from(Instant.parse("-5000-01-01T00:00:00Z"))))
        .containsExactly(Map.entry("startedAt", "is too long ago"));
    assertThat(rules.problems(between(Instant.MIN, Instant.MAX)))
        .containsOnlyKeys("startedAt", "finishedAt");
    // A clock that started again, or runs some hours ahead, doesn't stop a game from being saved.
    assertThat(rules.problems(from(Instant.EPOCH))).isEmpty();
    assertThat(rules.problems(from(START.plus(Duration.ofHours(12))))).isEmpty();
  }

  private static SaveFillRequest from(Instant startedAt) {
    return between(startedAt, startedAt.plusSeconds(60));
  }

  private static SaveFillRequest between(Instant startedAt, Instant finishedAt) {
    return new SaveFillRequest(
        UUID.randomUUID(), null, false, startedAt, finishedAt, 60_000L, List.of());
  }
}
