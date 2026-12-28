package io.github.kiple03.geoquiz.stats;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** The totals per day over HTTP (ADR 0070); the voyage's are in {@code VoyageApiTests}. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class DailyCountsTests {

  private static final String ROUND =
      "/api/leaderboards/map-click/place?method=click&score=7&durationMs=30000";

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private DailyCounts counts;

  @BeforeEach
  void noCounts() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
  }

  /** What is in the database, all days together. */
  private Map<String, Long> saved() {
    counts.save();
    Map<String, Long> saved = new HashMap<>();
    jdbc.sql("SELECT what, sum(count) AS count FROM daily_counts GROUP BY what")
        .query((rs, row) -> saved.put(rs.getString("what"), rs.getLong("count")))
        .list();
    return saved;
  }

  @Test
  void countsAVisitOnlyWhenTheSiteIsOpened() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session?visit=true");
    browser.get("/api/session");
    assertThat(saved()).isEqualTo(Map.of("visit", 1L));

    browser.get("/api/session?visit=true");
    assertThat(saved()).isEqualTo(Map.of("visit", 2L));
  }

  @Test
  void countsGamesFinishedLoggedOut() {
    BrowserClient guest = new BrowserClient(port);
    assertThat(guest.get(ROUND).status()).isEqualTo(200);
    assertThat(guest.get(ROUND + "&region=Europe").status()).isEqualTo(200);
    String fill = "/api/leaderboards/fill-the-map/place?found=41&durationMs=272000";
    assertThat(guest.get(fill).status()).isEqualTo(200);
    String areas =
        "/api/leaderboards/states-and-counties/place?country=no&score=12&durationMs=93000";
    assertThat(guest.get(areas + "&game=find").status()).isEqualTo(200);
    assertThat(guest.get(areas + "&game=fill").status()).isEqualTo(200);
    assertThat(saved())
        .isEqualTo(
            Map.of(
                "logged-out:map-click", 2L,
                "logged-out:fill-the-map", 1L,
                "logged-out:states-and-counties", 2L));
  }

  @Test
  void countsNoGameThatIsRefusedOrOfALoggedInPlayer() {
    BrowserClient guest = new BrowserClient(port);
    assertThat(guest.get(ROUND.replace("map-click", "made-up")).status()).isEqualTo(400);
    BrowserClient player = new BrowserClient(port);
    player.register("d" + UUID.randomUUID().toString().substring(0, 8), "correct horse");
    assertThat(player.get(ROUND).status()).isEqualTo(200);
    assertThat(saved()).isEmpty();
  }

  @Test
  void aDayGoesFromMidnightToMidnightInOslo() {
    DailyCounts late = new DailyCounts(jdbc, at("2027-01-01T22:59:59Z"));
    late.visit();
    late.save();
    DailyCounts next = new DailyCounts(jdbc, at("2027-01-01T23:00:00Z"));
    next.visit();
    next.save();
    assertThat(jdbc.sql("SELECT day FROM daily_counts ORDER BY day").query(LocalDate.class).list())
        .containsExactly(LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 2));
  }

  @Test
  void keepsTheCountsWhileTheDatabaseIsDown() {
    DailyCounts mine = new DailyCounts(jdbc, at("2027-01-01T12:00:00Z"));
    mine.visit();
    jdbc.sql("ALTER TABLE daily_counts RENAME TO away").update();
    try {
      mine.save();
      mine.visit();
    } finally {
      jdbc.sql("ALTER TABLE away RENAME TO daily_counts").update();
    }
    mine.save();
    mine.save();
    assertThat(saved()).isEqualTo(Map.of("visit", 2L));
  }

  private static Clock at(String time) {
    ZoneId zone = ZoneOffset.UTC;
    return Clock.fixed(Instant.parse(time), zone);
  }
}
