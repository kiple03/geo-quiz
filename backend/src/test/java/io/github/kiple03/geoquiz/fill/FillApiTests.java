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

/** Saving, bests and the boards of Fill the map over HTTP (ADRs 0047, 0054). */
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

  private static final String BOARD = "/api/leaderboards/fill-the-map";

  /** Saves a game as a new player, whose name it gives. */
  private String saveAsAnother(Map<String, Object> game) {
    BrowserClient other = new BrowserClient(port);
    String otherName = uniqueName();
    other.register(otherName, "correct horse");
    assertThat(other.post("/api/fill-results", game).status()).isEqualTo(201);
    return otherName;
  }

  private List<String> namesOn(String query) {
    JsonNode board = new BrowserClient(port).get(BOARD + query).json();
    List<String> names = new ArrayList<>();
    board.get("entries").forEach(entry -> names.add(entry.get("username").asString()));
    assertThat(board.get("players").asInt()).isEqualTo(names.size());
    return names;
  }

  @Test
  void eachRegionAndHardSettingHasItsOwnBoard() {
    String hardWorld = saveAsAnother(game(null, true, 20, "NOR", "FRA"));
    String europe = saveAsAnother(game("Europe", false, 20, "NOR", "FRA"));
    String hardEurope = saveAsAnother(game("Europe", true, 20, "NOR", "FRA"));
    // Each is 1st on its own board: the others, with more countries, are on other ones.
    for (String region : new String[] {null, "Asia"}) {
      String id = region == null ? "NOR" : "JPN";
      JsonNode saved = browser.post("/api/fill-results", game(region, false, 30, id)).json();
      assertThat(saved.at("/place/rank").asInt()).isEqualTo(1);
      assertThat(saved.at("/place/players").asInt()).isEqualTo(1);
    }
    JsonNode second = browser.post("/api/fill-results", game("Europe", true, 30, "NOR")).json();
    assertThat(second.at("/result/total").asInt()).isEqualTo(46);
    assertThat(second.at("/place/rank").asInt()).isEqualTo(2);

    // Without settings: the whole world in normal mode, as pages opened before ask for it.
    assertThat(namesOn("")).containsExactly(name);
    assertThat(namesOn("?hard=true")).containsExactly(hardWorld);
    assertThat(namesOn("?region=Europe")).containsExactly(europe);
    assertThat(namesOn("?region=Europe&hard=true")).containsExactly(hardEurope, name);
    assertThat(namesOn("?region=Asia")).containsExactly(name);
    assertThat(namesOn("?region=Asia&hard=true")).isEmpty();
  }

  @Test
  void theFirstPageHasEveryBoardAndTheRegionLastPlayed() {
    String hardEurope = saveAsAnother(game("Europe", true, 20, "NOR", "FRA"));
    browser.post("/api/fill-results", game(null, false, 30, "NOR"));
    browser.post("/api/fill-results", game("Europe", true, 30, "NOR"));
    // Saved when Asia had another size: on no board, but still the region last played.
    browser.post("/api/fill-results", game("Asia", false, 30, "JPN"));
    jdbc.sql("UPDATE fill_results SET total = total + 1 WHERE region = 'Asia'").update();

    JsonNode page = browser.get("/api/leaderboards").json();
    JsonNode boards = page.get("fillBoards");

    assertThat(boards.size()).isEqualTo(2);
    assertThat(boards.get(0).get("region").isNull()).isTrue();
    assertThat(boards.get(0).get("hard").asBoolean()).isFalse();
    assertThat(boards.get(0).get("yourRank").asInt()).isEqualTo(1);
    JsonNode europe = boards.get(1);
    assertThat(europe.get("region").asString()).isEqualTo("Europe");
    assertThat(europe.get("hard").asBoolean()).isTrue();
    assertThat(europe.get("players").asInt()).isEqualTo(2);
    assertThat(europe.at("/top/0/username").asString()).isEqualTo(hardEurope);
    assertThat(europe.at("/top/0/found").asInt()).isEqualTo(2);
    assertThat(europe.at("/top/1/username").asString()).isEqualTo(name);
    assertThat(europe.get("yourRank").asInt()).isEqualTo(2);
    assertThat(page.get("lastRegion").asString()).isEqualTo("Asia");

    JsonNode anyone = new BrowserClient(port).get("/api/leaderboards").json();
    assertThat(anyone.at("/fillBoards/1/yourRank").isNull()).isTrue();
    assertThat(anyone.get("lastRegion").isNull()).isTrue();
  }

  @Test
  void ranksOnlyGamesOfTheRegionsSizeToday() {
    Map<String, Object> old = game("Europe", false, 90, "NOR");
    browser.post("/api/fill-results", old);
    // As saved while Turkey counted as Europe (ADR 0050).
    stretch(46, 47);
    assertThat(namesOn("?region=Europe")).isEmpty();
    // Sent again: saved, but with no place.
    JsonNode again = browser.post("/api/fill-results", old).json();
    assertThat(again.at("/result/total").asInt()).isEqualTo(47);
    assertThat(again.get("place").isNull()).isTrue();

    // The old game doesn't hide a newer one, though it found more.
    JsonNode newer = browser.post("/api/fill-results", game("Europe", false, 90, "NOR")).json();
    assertThat(newer.at("/place/rank").asInt()).isEqualTo(1);
    JsonNode board = browser.get(BOARD + "?region=Europe").json();
    assertThat(board.at("/entries/0/found").asInt()).isEqualTo(1);
    assertThat(board.at("/entries/0/total").asInt()).isEqualTo(46);
  }

  @Test
  void leavesAHiddenPlayerOutButTellsThemTheirPlace() {
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :name")
        .param("name", name)
        .update();
    String shown = saveAsAnother(game("Europe", true, 30, "NOR", "FRA"));
    JsonNode saved = browser.post("/api/fill-results", game("Europe", true, 30, "NOR")).json();
    assertThat(saved.at("/place/rank").asInt()).isEqualTo(2);
    assertThat(namesOn("?region=Europe&hard=true")).containsExactly(shown);
  }

  @Test
  void tellsTheRankAGameWouldHaveOnItsBoard() {
    browser.post("/api/fill-results", game("Europe", true, 30, "NOR", "FRA"));
    BrowserClient visitor = new BrowserClient(port);
    String slower = "&found=2&durationMs=40000";
    assertThat(visitor.get(BOARD + "/place?region=Europe&hard=true" + slower).json().get("rank"))
        .hasToString("2");
    assertThat(visitor.get(BOARD + "/place?region=Europe" + slower).json().get("rank"))
        .hasToString("1");
    // More than Europe has.
    Response tooMany = visitor.get(BOARD + "/place?region=Europe&found=47&durationMs=90000");
    assertThat(tooMany.status()).isEqualTo(400);
    assertThat(tooMany.json().at("/errors/found").asString()).isEqualTo("must be from 1 to 46");
  }

  @Test
  void refusesABoardOfNoRegion() {
    for (String path : List.of("?region=Atlantis", "/place?region=Atlantis&found=1&durationMs=9")) {
      Response response = browser.get(BOARD + path);
      assertThat(response.status()).isEqualTo(400);
      assertThat(response.json().at("/errors/region").asString()).isEqualTo("is not a region");
    }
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
