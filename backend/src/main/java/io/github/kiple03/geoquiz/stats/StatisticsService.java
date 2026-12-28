package io.github.kiple03.geoquiz.stats;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * How much the site is used (ADR 0071): numbers per day in Oslo, from {@link DailyCounts}' table
 * and, for logged-in players, from the tables their accounts and games are saved in. Worked out
 * when read.
 */
@Service
class StatisticsService {

  /** The longest period of the page: whole weeks, as it shows a year by the week. */
  static final int DAYS = 52 * 7;

  /** How far back a player counts as playing now, today included. */
  private static final int ACTIVE_DAYS = 7;

  /** Every saved game of a logged-in player: the game's id, who and when. */
  private static final String GAMES =
      """
      (SELECT mode_id AS game, user_id, saved_at FROM rounds
       UNION ALL SELECT 'fill-the-map', user_id, saved_at FROM fill_results
       UNION ALL SELECT 'states-and-counties', user_id, saved_at FROM area_results
       UNION ALL SELECT 'daily-voyage', user_id, saved_at FROM voyage_rounds) AS games
      """;

  /**
   * Those who played: also A to Z, Find the city and Overland, which keep no row per game (their
   * games are counted apart).
   */
  private static final String PLAYED =
      """
      (SELECT user_id, saved_at FROM %s
       UNION ALL SELECT user_id, updated_at FROM letter_results
       UNION ALL SELECT user_id, saved_at FROM city_bests
       UNION ALL SELECT user_id, saved_at FROM overland_bests) AS played
      """
          .formatted(GAMES);

  /**
   * How often something happened on a day.
   *
   * @param what "visit", "new-player", or "logged-in:" or "logged-out:" and the game's id
   */
  record Count(LocalDate day, String what, long count) {}

  /**
   * @param today the last day
   * @param since the first day anything is known of: the first account there still is, or the first
   *     count (a deleted account's days stay counted); null without any
   * @param visitsSince the first day visits were counted; null before that. What was before is
   *     unknown, not 0.
   * @param players how many accounts there are
   * @param activePlayers how many of them finished a game in the last 7 days
   * @param counts of the last {@link #DAYS} days; what never happened on a day is left out
   */
  record Statistics(
      LocalDate today,
      LocalDate since,
      LocalDate visitsSince,
      long players,
      long activePlayers,
      List<Count> counts) {}

  private final JdbcClient jdbc;
  private final Clock clock;

  StatisticsService(JdbcClient jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  Statistics read() {
    LocalDate today = LocalDate.ofInstant(clock.instant(), DailyCounts.ZONE);
    LocalDate since =
        jdbc.sql(
                """
                SELECT least(
                  (SELECT min(created_at AT TIME ZONE :zone)::date FROM users),
                  (SELECT min(day) FROM daily_counts))
                """)
            .param("zone", DailyCounts.ZONE.getId())
            .query((rs, row) -> rs.getObject(1, LocalDate.class))
            .list()
            .getFirst();
    LocalDate visitsSince =
        jdbc.sql("SELECT min(day) FROM daily_counts WHERE what = 'visit'")
            .query((rs, row) -> rs.getObject(1, LocalDate.class))
            .list()
            .getFirst();
    long active =
        jdbc.sql("SELECT count(DISTINCT user_id) FROM " + PLAYED + " WHERE saved_at >= :from")
            .param("from", startOf(today.minusDays(ACTIVE_DAYS - 1)))
            .query(Long.class)
            .single();
    return new Statistics(
        today,
        since,
        visitsSince,
        jdbc.sql("SELECT count(*) FROM users").query(Long.class).single(),
        active,
        counts(today.minusDays(DAYS - 1)));
  }

  private List<Count> counts(LocalDate from) {
    return jdbc.sql(
            """
            SELECT day, what, count FROM daily_counts WHERE day >= :day
            UNION ALL
            SELECT (created_at AT TIME ZONE :zone)::date, 'new-player', count(*)
            FROM users WHERE created_at >= :from GROUP BY 1
            UNION ALL
            SELECT (saved_at AT TIME ZONE :zone)::date, 'logged-in:' || game, count(*)
            FROM %s WHERE saved_at >= :from GROUP BY 1, 2
            ORDER BY 1, 2
            """
                .formatted(GAMES))
        .param("day", from)
        .param("from", startOf(from))
        .param("zone", DailyCounts.ZONE.getId())
        .query((rs, row) ->
            new Count(
                rs.getObject("day", LocalDate.class), rs.getString("what"), rs.getLong("count")))
        .list();
  }

  private static OffsetDateTime startOf(LocalDate day) {
    return day.atStartOfDay(DailyCounts.ZONE).toOffsetDateTime();
  }
}
