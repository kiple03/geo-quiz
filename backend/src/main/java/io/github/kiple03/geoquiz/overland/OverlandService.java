package io.github.kiple03.geoquiz.overland;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.overland.OverlandRequests.JourneyBest;
import io.github.kiple03.geoquiz.overland.OverlandRequests.SaveJourneyRequest;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * The player's bests in Overland (ADR 0080), one per length: the fewest countries over a perfect
 * route, then the fastest. They are the player's own, on no leaderboard. The journey is made again
 * here from the countries named, and only the best is kept.
 */
@Service
class OverlandService {

  private final JdbcClient jdbc;
  private final Borders borders;

  OverlandService(JdbcClient jdbc, Borders borders) {
    this.jdbc = jdbc;
    this.borders = borders;
  }

  List<JourneyBest> bests(long userId) {
    return jdbc.sql(
            """
            SELECT length, extra, duration_ms, saved_at FROM overland_bests
            WHERE user_id = :userId ORDER BY length
            """)
        .param("userId", userId)
        .query((rs, row) ->
            new JourneyBest(
                rs.getString("length"),
                rs.getInt("extra"),
                rs.getLong("duration_ms"),
                rs.getObject("saved_at", OffsetDateTime.class).toInstant()))
        .list();
  }

  /**
   * Keeps a journey if it is the player's best of its length, so sending it again changes nothing.
   *
   * @throws InvalidFieldsException for a journey that can't have been made
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  void save(long userId, SaveJourneyRequest journey) {
    int extra = extraOf(journey);
    try {
      jdbc.sql(
              """
              INSERT INTO overland_bests AS mine (user_id, length, extra, duration_ms)
              VALUES (:userId, :length, :extra, :durationMs)
              ON CONFLICT (user_id, length) DO UPDATE
              SET extra = excluded.extra, duration_ms = excluded.duration_ms, saved_at = now()
              WHERE (excluded.extra, excluded.duration_ms) < (mine.extra, mine.duration_ms)
              """)
          .param("userId", userId)
          .param("length", journey.length())
          .param("extra", extra)
          .param("durationMs", journey.durationMs())
          .update();
    } catch (DataIntegrityViolationException e) {
      // The foreign key: all else is checked above.
      throw new AccountGoneException(userId);
    }
  }

  /**
   * Makes the journey again, and counts the countries named over those of a perfect route. One that
   * was shown to the player counts twice.
   */
  private int extraOf(SaveJourneyRequest journey) {
    Map<String, String> problems = new LinkedHashMap<>();
    Optional<JourneyLength> length = JourneyLength.of(journey.length());
    if (length.isEmpty()) problems.put("length", "is not a length");
    if (!borders.isCountry(journey.from())) problems.put("from", "is not a country");
    if (!borders.isCountry(journey.to())) problems.put("to", "is not a country");
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);

    OptionalInt perfect = borders.between(journey.from(), journey.to());
    if (perfect.isEmpty() || !length.get().has(perfect.getAsInt())) {
      throw new InvalidFieldsException(Map.of("to", "is not that far by land"));
    }

    // The route only grows from the start: bordering the destination isn't enough.
    Set<String> reached = new HashSet<>(Set.of(journey.from()));
    boolean arrived = false;
    for (int i = 0; i < journey.named().size(); i++) {
      String id = journey.named().get(i);
      String field = "named[" + i + "]";
      if (!borders.isCountry(id)) problems.put(field, "is not a country");
      else if (arrived) problems.put(field, "comes after the end");
      else if (reached.contains(id) || id.equals(journey.to()))
        problems.put(field, "is on the route already");
      if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
      // One that borders nothing reached so far only counts against the player.
      if (borders.of(id).stream().noneMatch(reached::contains)) continue;
      reached.add(id);
      arrived = borders.of(id).contains(journey.to());
    }
    if (!arrived) throw new InvalidFieldsException(Map.of("named", "stop too early"));
    // Only a country on the route is ever shown, and the start isn't one named.
    if (journey.shown() > reached.size() - 1) {
      throw new InvalidFieldsException(Map.of("shown", "is more than there are on the route"));
    }
    return journey.named().size() + journey.shown() - perfect.getAsInt();
  }
}
