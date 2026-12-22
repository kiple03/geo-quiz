package io.github.kiple03.geoquiz.fill;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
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
import tools.jackson.databind.JsonNode;

/** Saving, bests and the board of Fill the map over HTTP (ADR 0047). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class FillApiTests {

  private static final Instant START = Instant.parse("2026-12-21T10:00:00Z");

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;

  private BrowserClient browser;
  private String name;

  @BeforeEach
  void loggedIn() {
    // Every test starts on an empty board.
    jdbc.sql("DELETE FROM fill_results").update();
    browser = new BrowserClient(port);
    name = uniqueName();
    browser.register(name, "correct horse");
  }

  private static String uniqueName() {
    return "f" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  /** A game as the frontend sends it: these countries, a second apart, in {@code seconds}. */
  private static Map<String, Object> game(
      String region, boolean hard, long seconds, String... ids) {
    List<Map<String, Object>> found = new ArrayList<>();
    for (int i = 0; i < ids.length; i++) found.add(Map.of("id", ids[i], "atMs", 1000L * (i + 1)));
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("region", region);
    body.put("hard", hard);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(seconds + 60).toString());
    body.put("durationMs", seconds * 1000);
    body.put("found", found);
    return body;
  }

  @Test
  void savesAGameOnceWithItsPlace() {
    Map<String, Object> game = game(null, false, 30, "NOR", "FRA", "BRA");
    Response saved = browser.post("/api/fill-results", game);
    assertThat(saved.status()).isEqualTo(201);
    JsonNode body = saved.json();
    assertThat(body.at("/result/found").asInt()).isEqualTo(3);
    assertThat(body.at("/result/total").asInt()).isEqualTo(197);
    assertThat(body.at("/result/durationMs").asLong()).isEqualTo(30_000);
    assertThat(body.at("/place/rank").asInt()).isEqualTo(1);

    // Sent again: not saved twice.
    assertThat(browser.post("/api/fill-results", game).status()).isEqualTo(200);
    assertThat(
            jdbc.sql("SELECT found_ids FROM fill_results")
                .query((rs, row) -> List.of((String[]) rs.getArray(1).getArray()))
                .list())
        .containsExactly(List.of("NOR", "FRA", "BRA"));
  }

  @Test
  void aRegionOrHardModeIsOnNoBoard() {
    Response region = browser.post("/api/fill-results", game("Europe", false, 30, "NOR"));
    assertThat(region.json().at("/result/total").asInt()).isEqualTo(46);
    assertThat(region.json().get("place").isNull()).isTrue();
    Response hard = browser.post("/api/fill-results", game(null, true, 30, "NOR"));
    assertThat(hard.json().get("place").isNull()).isTrue();
    assertThat(browser.get("/api/leaderboards/fill-the-map").json().get("players").asInt())
        .isZero();
  }

  @Test
  void refusesAGameThatCantBe() {
    Response response = browser.post("/api/fill-results", game("Europe", false, 30, "BRA"));
    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().at("/errors/found[0].id").asString())
        .isEqualTo("is not in the region");
  }

  @Test
  void needsALoginForTheirOwnGames() {
    BrowserClient visitor = new BrowserClient(port);
    assertThat(visitor.get("/api/fill-results/mine/bests").status()).isEqualTo(401);
    assertThat(visitor.get("/api/leaderboards/fill-the-map").status()).isEqualTo(200);
  }

  @Test
  void keepsTheBestPerRegionAndSetting() {
    browser.post("/api/fill-results", game(null, false, 30, "NOR"));
    browser.post("/api/fill-results", game(null, false, 90, "NOR", "FRA"));
    browser.post("/api/fill-results", game(null, false, 60, "NOR", "SWE"));
    browser.post("/api/fill-results", game("Oceania", true, 30, "AUS"));
    JsonNode bests = browser.get("/api/fill-results/mine/bests").json().get("bests");
    assertThat(bests).hasSize(2);
    JsonNode world = bests.get(0);
    assertThat(world.get("region").isNull()).isTrue();
    assertThat(world.get("played").asInt()).isEqualTo(3);
    assertThat(world.at("/best/found").asInt()).isEqualTo(2);
    assertThat(world.at("/best/durationMs").asLong()).isEqualTo(60_000);
    assertThat(bests.get(1).get("region").asString()).isEqualTo("Oceania");

    JsonNode mine = browser.get("/api/fill-results/mine").json();
    assertThat(mine.get("results")).hasSize(4);
    assertThat(mine.get("next").isNull()).isTrue();
  }

  @Test
  void aBestIsTheFewestMissedAlsoAcrossARegionChangingSize() {
    browser.post("/api/fill-results", game("Europe", false, 90, "NOR"));
    // As saved while Turkey counted as Europe: more found, but more missed (ADR 0050).
    stretch(46, 47);
    browser.post("/api/fill-results", game("Europe", false, 120, "FRA"));
    jdbc.sql("UPDATE fill_results SET total = 1 WHERE found = 1").update();

    JsonNode best = browser.get("/api/fill-results/mine/bests").json().at("/bests/0/best");
    assertThat(best.get("total").asInt()).isEqualTo(1);
  }

  /** Makes the saved game one of {@code found} of {@code total}, without typing them all. */
  private void stretch(int found, int total) {
    jdbc.sql(
            """
            UPDATE fill_results SET found = :found, total = :total,
                   found_ids = array_fill('NOR'::text, ARRAY[:found])
            """)
        .param("found", found)
        .param("total", total)
        .update();
  }

  @Test
  void ranksMostCountriesThenTheTime() {
    browser.post("/api/fill-results", game(null, false, 30, "NOR", "FRA"));
    BrowserClient other = new BrowserClient(port);
    String otherName = uniqueName();
    other.register(otherName, "correct horse");
    other.post("/api/fill-results", game(null, false, 20, "NOR", "FRA"));
    BrowserClient third = new BrowserClient(port);
    third.register(uniqueName(), "correct horse");
    third.post("/api/fill-results", game(null, false, 10, "NOR"));

    JsonNode board = new BrowserClient(port).get("/api/leaderboards/fill-the-map").json();
    assertThat(board.get("players").asInt()).isEqualTo(3);
    assertThat(board.at("/entries/0/username").asString()).isEqualTo(otherName);
    assertThat(board.at("/entries/1/username").asString()).isEqualTo(name);
    assertThat(board.at("/entries/2/found").asInt()).isEqualTo(1);

    JsonNode place =
        new BrowserClient(port)
            .get("/api/leaderboards/fill-the-map/place?found=2&durationMs=25000")
            .json();
    assertThat(place.get("rank").asInt()).isEqualTo(2);
    // Faster than anyone types: no rank.
    assertThat(
            new BrowserClient(port)
                .get("/api/leaderboards/fill-the-map/place?found=100&durationMs=1000")
                .json()
                .get("rank")
                .isNull())
        .isTrue();
  }

  @Test
  void goesWithTheAccount() {
    browser.post("/api/fill-results", game(null, false, 30, "NOR"));
    assertThat(browser.post("/api/account/delete", Map.of("password", "correct horse")).status())
        .isLessThan(300);
    assertThat(jdbc.sql("SELECT count(*) FROM fill_results").query(Long.class).single()).isZero();
  }
}
