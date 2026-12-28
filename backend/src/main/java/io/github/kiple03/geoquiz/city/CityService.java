package io.github.kiple03.geoquiz.city;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.city.CityData.City;
import io.github.kiple03.geoquiz.city.CityRequests.AskedCity;
import io.github.kiple03.geoquiz.city.CityRequests.CityBest;
import io.github.kiple03.geoquiz.city.CityRequests.Guess;
import io.github.kiple03.geoquiz.city.CityRequests.SaveCityRoundRequest;
import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * The player's bests in Find the city (ADR 0078), one per region and level: the most found, then
 * the fewest tries, then the fewest km. They are the player's own, on no leaderboard. The round is
 * scored here from its guesses, and only the best score is kept.
 */
@Service
class CityService {

  static final int CITIES = 10;
  static final int TRIES = 3;

  private static final double EARTH_RADIUS_KM = 6371;

  /** The region of a round of the whole world, in the table. */
  private static final String WORLD = "World";

  private record Score(int found, int tries, int km) {}

  private final JdbcClient jdbc;
  private final CityData cities;
  private final CountryData countries;

  CityService(JdbcClient jdbc, CityData cities, CountryData countries) {
    this.jdbc = jdbc;
    this.cities = cities;
    this.countries = countries;
  }

  List<CityBest> bests(long userId) {
    return jdbc.sql(
            """
            SELECT region, level, found, tries, km, saved_at FROM city_bests
            WHERE user_id = :userId ORDER BY region, level
            """)
        .param("userId", userId)
        .query((rs, row) -> {
          String region = rs.getString("region");
          return new CityBest(
              region.equals(WORLD) ? null : region,
              rs.getString("level"),
              rs.getInt("found"),
              rs.getInt("tries"),
              rs.getInt("km"),
              rs.getObject("saved_at", OffsetDateTime.class).toInstant());
        })
        .list();
  }

  /**
   * Keeps a round if it is the player's best with its settings, so sending it again changes
   * nothing.
   *
   * @throws InvalidFieldsException for a round that can't have been played
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  void save(long userId, SaveCityRoundRequest round) {
    Score score = score(round);
    try {
      jdbc.sql(
              """
              INSERT INTO city_bests AS mine (user_id, region, level, found, tries, km)
              VALUES (:userId, :region, :level, :found, :tries, :km)
              ON CONFLICT (user_id, region, level) DO UPDATE
              SET found = excluded.found, tries = excluded.tries, km = excluded.km,
                  saved_at = now()
              WHERE excluded.found > mine.found
                 OR (excluded.found = mine.found
                     AND (excluded.tries, excluded.km) < (mine.tries, mine.km))
              """)
          .param("userId", userId)
          .param("region", round.region() == null ? WORLD : round.region())
          .param("level", round.level())
          .param("found", score.found())
          .param("tries", score.tries())
          .param("km", score.km())
          .update();
    } catch (DataIntegrityViolationException e) {
      // The foreign key: all else is checked above.
      throw new AccountGoneException(userId);
    }
  }

  /** Checks the round and works out its score: a city's last guess gives its km. */
  private Score score(SaveCityRoundRequest round) {
    Map<String, String> problems = new LinkedHashMap<>();
    if (round.region() != null && !countries.regions().contains(round.region())) {
      problems.put("region", "is not a region");
    }
    Optional<CityLevel> level = CityLevel.of(round.level());
    if (level.isEmpty()) problems.put("level", "is not a level");
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);

    Set<String> asked = new HashSet<>();
    int found = 0;
    int tries = 0;
    double km = 0;
    for (int i = 0; i < round.cities().size(); i++) {
      AskedCity entry = round.cities().get(i);
      String field = "cities[" + i + "].";
      City city = cities.find(entry.name()).orElse(null);
      if (city == null) {
        problems.put(field + "name", "is not a city of the game");
        continue;
      }
      if (!asked.add(entry.name())) problems.put(field + "name", "is asked twice");
      if (round.region() != null
          && !round.region().equals(countries.regionOf(city.country()).orElse(null))) {
        problems.put(field + "name", "is not in the region");
      }
      boolean hit = false;
      double off = 0;
      for (Guess guess : entry.guesses()) {
        if (hit) problems.put(field + "guesses", "go on after the city was found");
        off = Math.max(0, kmBetween(guess, city) - city.radius());
        hit = off <= level.get().km;
      }
      tries += entry.guesses().size();
      km += off;
      if (hit) found++;
      else if (entry.guesses().size() < TRIES) problems.put(field + "guesses", "stop too early");
    }
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
    return new Score(found, tries, (int) Math.round(km));
  }

  private static double kmBetween(Guess guess, City city) {
    double lat1 = Math.toRadians(guess.lat());
    double lat2 = Math.toRadians(city.lat());
    double halfLat = Math.sin((lat2 - lat1) / 2);
    double halfLon = Math.sin(Math.toRadians(city.lon() - guess.lon()) / 2);
    double h = halfLat * halfLat + Math.cos(lat1) * Math.cos(lat2) * halfLon * halfLon;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }
}
