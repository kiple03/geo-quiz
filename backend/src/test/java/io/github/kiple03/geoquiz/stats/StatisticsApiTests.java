package io.github.kiple03.geoquiz.stats;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.account.AdminProperties;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;

/** The admin's statistics over HTTP (ADR 0071): who gets them, and that the numbers are right. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class StatisticsApiTests {

  /** Midnight in Oslo, in winter, is 23:00 UTC the day before. */
  private static final LocalDate TODAY = LocalDate.now(DailyCounts.ZONE);

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private DailyCounts counts;

  /** Whose id is only known once they have registered. */
  @MockitoBean private AdminProperties properties;

  @BeforeEach
  void nothingYet() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
    jdbc.sql("DELETE FROM users").update();
  }

  private BrowserClient registered(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, "correct horse");
    return browser;
  }

  private BrowserClient admin() {
    BrowserClient admin = registered("Marit");
    when(properties.isAdmin(idOf("Marit"))).thenReturn(true);
    return admin;
  }

  private long idOf(String username) {
    return jdbc.sql("SELECT id FROM users WHERE username = :username")
        .param("username", username)
        .query(Long.class)
        .single();
  }

  private long player(String username, OffsetDateTime createdAt) {
    return jdbc.sql(
            """
            INSERT INTO users (username, password_hash, created_at)
            VALUES (:username, 'x', :createdAt) RETURNING id
            """)
        .param("username", username)
        .param("createdAt", createdAt)
        .query(Long.class)
        .single();
  }

  /** Saves a game: its table, the columns only it has, and their values. */
  private void game(String table, String columns, String values, long user, OffsetDateTime at) {
    jdbc.sql(
            "INSERT INTO %s (user_id, duration_ms, started_at, finished_at, saved_at, total, score%s)"
                    .formatted(table, columns)
                    .replace("score", table.equals("fill_results") ? "found" : "score")
                + " VALUES (:user, 1, :at, :at, :at, 10, 0%s)".formatted(values))
        .param("user", user)
        .param("at", at)
        .update();
  }

  private void round(long user, OffsetDateTime at) {
    game(
        "rounds",
        ", client_round_id, mode_id, regions, answer_method, territories",
        ", '" + UUID.randomUUID() + "', 'map-click', '{}', 'click', false",
        user,
        at);
  }

  private static OffsetDateTime startOf(LocalDate day) {
    return day.atStartOfDay(DailyCounts.ZONE).toOffsetDateTime();
  }

  private static List<String> lines(JsonNode statistics) {
    List<String> lines = new ArrayList<>();
    for (JsonNode count : statistics.get("counts")) {
      lines.add(
          count.get("day").asString()
              + " "
              + count.get("what").asString()
              + " "
              + count.get("count").asLong());
    }
    return lines;
  }

  @Test
  void anyoneElseGetsTheAnswerOfAnAddressThatDoesNotExist() {
    BrowserClient player = registered("Player");
    Response refused = player.get("/api/statistics");
    Response unknown = player.get("/api/statistisc");
    assertThat(refused.status()).isEqualTo(404);
    assertThat(refused.body()).isEqualTo(unknown.body().replace("statistisc", "statistics"));

    BrowserClient guest = new BrowserClient(port);
    assertThat(guest.get("/api/statistics").status()).isEqualTo(401);
    assertThat(guest.get("/api/statistisc").status()).isEqualTo(401);
  }

  @Test
  void theSessionSaysWhoTheAdminIs() {
    BrowserClient admin = admin();
    assertThat(admin.get("/api/session").json().at("/user/admin").asBoolean()).isTrue();
    BrowserClient again = new BrowserClient(port);
    again.get("/api/session");
    Response login =
        again.post("/api/auth/login", new BrowserClient.Credentials("marit", "correct horse"));
    assertThat(login.json().get("admin").asBoolean()).isTrue();

    BrowserClient player = registered("Player");
    assertThat(player.get("/api/session").json().at("/user/admin").asBoolean()).isFalse();
  }

  @Test
  void isNobodysWithoutTheSetting() {
    assertThat(new AdminProperties(null).isAdmin(1)).isFalse();
    assertThat(new AdminProperties(1L).isAdmin(1)).isTrue();
    assertThat(new AdminProperties(1L).isAdmin(2)).isFalse();
  }

  @Test
  void countsEachKindOfGameOnItsDayInOslo() {
    BrowserClient admin = admin();
    LocalDate day = TODAY.minusDays(10);
    long ida = player("Ida", startOf(day));
    long ola = player("Ola", startOf(day).minusSeconds(1));
    round(ida, startOf(day));
    round(ola, startOf(day).plusHours(5));
    round(ola, startOf(day).minusSeconds(1));
    game(
        "fill_results",
        ", client_result_id, hard, found_ids",
        ", '" + UUID.randomUUID() + "', false, '{}'",
        ida,
        startOf(TODAY));
    game(
        "area_results",
        ", client_result_id, country, game, right_ids",
        ", '" + UUID.randomUUID() + "', 'no', 'find', '{}'",
        ida,
        startOf(TODAY));
    game("voyage_rounds", ", day", ", '" + TODAY + "'", ida, startOf(TODAY));
    jdbc.sql("INSERT INTO daily_counts VALUES (:day, 'visit', 5), (:day, 'logged-out:capital', 2)")
        .param("day", day)
        .update();

    JsonNode statistics = admin.get("/api/statistics").json();
    assertThat(lines(statistics))
        .containsExactly(
            day.minusDays(1) + " logged-in:map-click 1",
            day.minusDays(1) + " new-player 1",
            day + " logged-in:map-click 2",
            day + " logged-out:capital 2",
            day + " new-player 1",
            day + " visit 5",
            TODAY + " logged-in:daily-voyage 1",
            TODAY + " logged-in:fill-the-map 1",
            TODAY + " logged-in:states-and-counties 1",
            TODAY + " new-player 1");
    assertThat(statistics.get("today").asString()).isEqualTo(TODAY.toString());
    assertThat(statistics.get("since").asString()).isEqualTo(day.minusDays(1).toString());
    assertThat(statistics.get("visitsSince").asString()).isEqualTo(day.toString());
    assertThat(statistics.get("players").asInt()).isEqualTo(3);
    // Only Ida: Ola's last game was ten days ago, and the admin has none.
    assertThat(statistics.get("activePlayers").asInt()).isEqualTo(1);
  }

  @Test
  void leavesOutWhatIsOlderThanAYear() {
    BrowserClient admin = admin();
    LocalDate first = TODAY.minusDays(StatisticsService.DAYS - 1);
    long ida = player("Ida", startOf(first).minusDays(40));
    round(ida, startOf(first).minusSeconds(1));
    round(ida, startOf(first));
    jdbc.sql("INSERT INTO daily_counts VALUES (:before, 'visit', 5), (:first, 'visit', 6)")
        .param("before", first.minusDays(1))
        .param("first", first)
        .update();
    JsonNode statistics = admin.get("/api/statistics").json();
    assertThat(lines(statistics))
        .containsExactly(
            first + " logged-in:map-click 1", first + " visit 6", TODAY + " new-player 1");
    assertThat(statistics.get("visitsSince").asString()).isEqualTo(first.minusDays(1).toString());
  }

  @Test
  void aPlayerOfOnlyAToZIsPlayingToo() {
    BrowserClient admin = admin();
    long ida = player("Ida", startOf(TODAY));
    jdbc.sql("INSERT INTO letter_results (user_id, letter, found) VALUES (:user, 'S', 7)")
        .param("user", ida)
        .update();
    JsonNode statistics = admin.get("/api/statistics").json();
    assertThat(statistics.get("activePlayers").asInt()).isEqualTo(1);
    // Its games are counted as they are finished, not by the letters.
    assertThat(lines(statistics)).containsExactly(TODAY + " new-player 2");
  }

  @Test
  void aPlayerOfOnlyFindTheCityIsPlayingToo() {
    BrowserClient admin = admin();
    long ida = player("Ida", startOf(TODAY));
    jdbc.sql(
            """
            INSERT INTO city_bests (user_id, region, level, found, tries, km)
            VALUES (:user, 'World', 'easy', 7, 18, 2400)
            """)
        .param("user", ida)
        .update();
    assertThat(admin.get("/api/statistics").json().get("activePlayers").asInt()).isEqualTo(1);
  }

  @Test
  void aPlayerOfOnlyOverlandIsPlayingToo() {
    BrowserClient admin = admin();
    long ida = player("Ida", startOf(TODAY));
    jdbc.sql(
            """
            INSERT INTO overland_bests (user_id, length, extra, duration_ms)
            VALUES (:user, 'long', 1, 90000)
            """)
        .param("user", ida)
        .update();
    assertThat(admin.get("/api/statistics").json().get("activePlayers").asInt()).isEqualTo(1);
  }

  @Test
  void theFirstAccountsDaysStayKnownWithoutIt() {
    BrowserClient admin = admin();
    LocalDate day = TODAY.minusDays(20);
    jdbc.sql("INSERT INTO daily_counts VALUES (:day, 'logged-out:capital', 2)")
        .param("day", day)
        .update();
    JsonNode statistics = admin.get("/api/statistics").json();
    assertThat(statistics.get("since").asString()).isEqualTo(day.toString());
    assertThat(statistics.get("visitsSince").isNull()).isTrue();
  }

  @Test
  void saysWhatIsNotKnownYet() {
    BrowserClient admin = admin();
    JsonNode statistics = admin.get("/api/statistics").json();
    assertThat(statistics.get("visitsSince").isNull()).isTrue();
    assertThat(statistics.get("activePlayers").asInt()).isZero();
  }
}
