package io.github.kiple03.geoquiz.fill;

import io.github.kiple03.geoquiz.fill.FillRequests.FoundRequest;
import io.github.kiple03.geoquiz.fill.FillRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.round.GameDates;
import java.time.Clock;
import java.time.Duration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * What a saved game of Fill the map must be (ADR 0047), checked against the country data: every
 * country found is a country (not a territory), in the game's region, and found once; the times go
 * up, no closer than {@link #MIN_GAP}, and fit in the game's time; its dates pass {@link
 * GameDates}.
 */
@Component
public class FillRules {

  /**
   * No name can be typed faster: two countries are never found closer together than this. Keep in
   * step with the frontend's {@code MIN_GAP_MS}.
   */
  public static final Duration MIN_GAP = Duration.ofMillis(250);

  private final CountryData countries;
  private final Clock clock;

  FillRules(CountryData countries, Clock clock) {
    this.countries = countries;
    this.clock = clock;
  }

  /** How many countries a game of this region has (null: the whole world); 0 for no region. */
  public int totalIn(String region) {
    if (region == null) {
      return countries.regions().stream().mapToInt(r -> countries.countIn(r, false)).sum();
    }
    return countries.regions().contains(region) ? countries.countIn(region, false) : 0;
  }

  /** What is wrong with the game, by field; empty if nothing is. */
  Map<String, String> problems(SaveFillRequest game) {
    Map<String, String> problems = new LinkedHashMap<>();
    if (game.region() != null && totalIn(game.region()) == 0) {
      problems.put("region", "is not a region");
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
    long last = -MIN_GAP.toMillis();
    for (int i = 0; i < game.found().size(); i++) {
      FoundRequest found = game.found().get(i);
      String field = "found[" + i + "]";
      String id = found.id();
      if (!countries.exists(id)) {
        problems.put(field + ".id", "is not a known country");
      } else if (countries.isTerritory(id)) {
        problems.put(field + ".id", "is a territory");
      } else if (game.region() != null
          && !countries.regionOf(id).map(game.region()::equals).orElse(false)) {
        problems.put(field + ".id", "is not in the region");
      } else if (!seen.add(id)) {
        problems.put(field + ".id", "is found twice");
      }
      if (found.atMs() - last < MIN_GAP.toMillis()) {
        problems.put(field + ".atMs", "is too soon after the one before");
      } else if (found.atMs() > game.durationMs()) {
        problems.put(field + ".atMs", "is after the end of the game");
      }
      last = found.atMs();
    }
    return problems;
  }
}
