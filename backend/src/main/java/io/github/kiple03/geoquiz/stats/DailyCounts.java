package io.github.kiple03.geoquiz.stats;

import jakarta.annotation.PreDestroy;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Totals per day of what no other table knows (ADR 0070): visits, games finished logged out, and
 * those of A to Z, Find the city and Overland. Only numbers: never who, from where or when on the
 * day. Counted in memory and added to the database every minute, so a visit never waits for it; a
 * crash loses a minute at most.
 */
@Component
public class DailyCounts {

  private static final Logger log = LoggerFactory.getLogger(DailyCounts.class);

  /** The site's days, as the voyage's. */
  static final ZoneId ZONE = ZoneId.of("Europe/Oslo");

  private record Key(LocalDate day, String what) {}

  private final Map<Key, Long> waiting = new ConcurrentHashMap<>();
  private final JdbcClient jdbc;
  private final Clock clock;

  DailyCounts(JdbcClient jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  /** The site was opened (a page load, not a person). */
  public void visit() {
    add("visit");
  }

  /**
   * A logged-out player finished a game.
   *
   * @param game its id, already checked: each new one is a row
   */
  public void loggedOutGame(String game) {
    add("logged-out:" + game);
  }

  /**
   * A logged-in player finished a game that has no row of its own for each (ADRs 0077, 0078, 0080).
   */
  public void loggedInGame(String game) {
    add("logged-in:" + game);
  }

  private void add(String what) {
    waiting.merge(new Key(LocalDate.ofInstant(clock.instant(), ZONE), what), 1L, Long::sum);
  }

  /** Adds what was counted since the last time to the database; also when the server stops. */
  @Scheduled(initialDelay = 1, fixedDelay = 1, timeUnit = TimeUnit.MINUTES)
  @PreDestroy
  public void save() {
    for (Key key : waiting.keySet()) {
      Long count = waiting.remove(key);
      if (count == null) continue;
      try {
        jdbc.sql(
                """
                INSERT INTO daily_counts (day, what, count) VALUES (:day, :what, :count)
                ON CONFLICT (day, what) DO UPDATE SET count = daily_counts.count + excluded.count
                """)
            .param("day", key.day())
            .param("what", key.what())
            .param("count", count)
            .update();
      } catch (RuntimeException e) {
        waiting.merge(key, count, Long::sum);
        log.warn("Could not save the daily counts; trying again in a minute", e);
        return;
      }
    }
  }
}
