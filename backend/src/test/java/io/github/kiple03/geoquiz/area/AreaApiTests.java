package io.github.kiple03.geoquiz.area;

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

/** Saving, bests and the one leaderboard of "States and counties" over HTTP (ADR 0069). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AreaApiTests {

  private static final Instant START = Instant.parse("2026-12-21T10:00:00Z");
  private static final String BOARD = "/api/leaderboards/states-and-counties";

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private AreaData areas;

  private BrowserClient browser;
  private String name;
  private List<String> counties;
  private List<String> states;

  @BeforeEach
  void loggedIn() {
    // Every test starts on an empty leaderboard.
    jdbc.sql("DELETE FROM area_results").update();
    browser = new BrowserClient(port);
    name = uniqueName();
    browser.register(name, "correct horse");
    counties = areas.idsOf("no").stream().sorted().toList();
    states = areas.idsOf("us").stream().sorted().toList();
  }

  private static String uniqueName() {
    return "a" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  private static Map<String, Object> game(String country, long seconds) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("country", country);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(seconds).toString());
    return body;
  }

  /** A map as the frontend sends it: these places, a second apart, in {@code seconds}. */
  private static Map<String, Object> fill(String country, long seconds, String... ids) {
    List<Map<String, Object>> found = new ArrayList<>();
    for (int i = 0; i < ids.length; i++) found.add(Map.of("id", ids[i], "atMs", 1000L * (i + 1)));
    Map<String, Object> body = game(country, seconds + 60);
    body.put("durationMs", seconds * 1000);
    body.put("found", found);
    return body;
  }

  /** A round on these states: each answered in 2 s, 3 s apart, the last {@code wrong} wrong. */
  private static Map<String, Object> find(List<String> asked, int wrong) {
    return find("us", asked, wrong, 2000);
  }

  /** A round on a country's places, each answered in {@code ms}, at most 3 s. */
  private static Map<String, Object> find(String country, List<String> asked, int wrong, long ms) {
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < asked.size(); i++) {
      boolean right = i < asked.size() - wrong;
      answers.add(
          Map.of(
              "targetId", asked.get(i),
              "answer", right ? asked.get(i) : asked.get(0),
              "askedAt", START.plusSeconds(3L * i).toString(),
              "answeredAt", START.plusSeconds(3L * i).plusMillis(ms).toString()));
    }
    Map<String, Object> body = game(country, 3L * asked.size());
    body.put("answers", answers);
    return body;
  }

  private Response saveFill(Map<String, Object> body) {
    return browser.post("/api/area-results/fill", body);
  }

  private Response saveFind(Map<String, Object> body) {
    return browser.post("/api/area-results/find", body);
  }

  /** Saves a round as a new player, whose name it gives. */
  private String saveAsAnother(Map<String, Object> body) {
    BrowserClient other = new BrowserClient(port);
    String otherName = uniqueName();
    other.register(otherName, "correct horse");
    assertThat(other.post("/api/area-results/find", body).status()).isEqualTo(201);
    return otherName;
  }

  private List<String> namesOn(String country) {
    JsonNode board = new BrowserClient(port).get(BOARD + "?country=" + country).json();
    List<String> names = new ArrayList<>();
    board.get("entries").forEach(entry -> names.add(entry.get("username").asString()));
    assertThat(board.get("players").asInt()).isEqualTo(names.size());
    return names;
  }

  @Test
  void savesAMapOnceOnNoLeaderboard() {
    Map<String, Object> map = fill("no", 30, "NO-03", "NO-46");
    Response saved = saveFill(map);
    assertThat(saved.status()).isEqualTo(201);
    JsonNode body = saved.json();
    assertThat(body.at("/result/game").asString()).isEqualTo("fill");
    assertThat(body.at("/result/score").asInt()).isEqualTo(2);
    assertThat(body.at("/result/total").asInt()).isEqualTo(15);
    assertThat(body.get("place").isNull()).isTrue();
    assertThat(namesOn("no")).isEmpty();

    // Sent again: not saved twice.
    Response again = saveFill(map);
    assertThat(again.status()).isEqualTo(200);
    assertThat(jdbc.sql("SELECT count(*) FROM area_results").query(Long.class).single()).isOne();
  }

  @Test
  void scoresAndTimesARoundAndTellsItsPlace() {
    Response saved = browser.post("/api/area-results/find", find(states, 3));
    assertThat(saved.status()).isEqualTo(201);
    JsonNode body = saved.json();
    assertThat(body.at("/result/score").asInt()).isEqualTo(47);
    assertThat(body.at("/result/total").asInt()).isEqualTo(50);
    assertThat(body.at("/result/durationMs").asLong()).isEqualTo(100_000);
    assertThat(body.at("/place/rank").asInt()).isEqualTo(1);
    assertThat(body.at("/place/thisRound").asBoolean()).isTrue();
    assertThat(namesOn("us")).containsExactly(name);
    // A worse one after it: the place is the better round's.
    JsonNode worse = saveFind(find(states, 9)).json();
    assertThat(worse.at("/place/rank").asInt()).isEqualTo(1);
    assertThat(worse.at("/place/thisRound").asBoolean()).isFalse();
    // Nor does it count as a round on countries.
    assertThat(browser.get("/api/rounds/mine").json().get("rounds")).isEmpty();
  }

  @Test
  void refusesGamesThatCantBe() {
    assertThat(saveFill(fill("us", 30, "NO-03")).json().at("/errors/found[0].id").asString())
        .isEqualTo("is not a place in the country");
    // D.C. is on the map, but no state.
    assertThat(saveFill(fill("us", 30, "US-DC")).status()).isEqualTo(400);
    assertThat(
            saveFill(fill("no", 30, "NO-03", "NO-03")).json().at("/errors/found[1].id").asString())
        .isEqualTo("is found twice");
    assertThat(
            saveFill(fill("no", 1, "NO-03", "NO-46")).json().at("/errors/found[1].atMs").asString())
        .isEqualTo("is after the end of the game");
    assertThat(saveFill(fill("se", 30)).json().at("/errors/country").asString())
        .isEqualTo("is not in the game");
    List<String> twice = new ArrayList<>(states);
    twice.set(9, states.get(0));
    assertThat(
            browser
                .post("/api/area-results/find", find(twice, 0))
                .json()
                .at("/errors/answers[9].targetId")
                .asString())
        .isEqualTo("is asked twice");
    // Every state is asked, not some of them.
    assertThat(
            browser
                .post("/api/area-results/find", find(states.subList(0, 49), 0))
                .json()
                .at("/errors/answers")
                .asString())
        .isEqualTo("must ask every place once");
  }

  @Test
  void ranksMostRightThenTheTimeOnAListPerCountry() {
    saveFind(find("no", counties, 1, 2000));
    String faster = saveAsAnother(find("no", counties, 1, 1500));
    String fewer = saveAsAnother(find("no", counties, 2, 1000));
    // Faster than anyone answers: saved, but not ranked.
    saveAsAnother(find("no", counties, 0, 400));
    String american = saveAsAnother(find(states, 40));
    // A map is on no leaderboard, however full.
    saveFill(fill("us", 60, states.toArray(String[]::new)));
    assertThat(namesOn("no")).containsExactly(faster, name, fewer);
    assertThat(namesOn("us")).containsExactly(american);
    assertThat(browser.get(BOARD + "?country=se").status()).isEqualTo(400);
  }

  @Test
  void tellsThePlaceARoundNobodySavedWouldHave() {
    saveFind(find("no", counties, 1, 2000)); // 14 in 30 s
    BrowserClient visitor = new BrowserClient(port);
    String place = BOARD + "/place?country=no";
    String find = place + "&game=find";
    assertThat(visitor.get(find + "&score=14&durationMs=31000").json().get("rank").asInt())
        .isEqualTo(2);
    assertThat(visitor.get(find + "&score=15&durationMs=31000").json().get("rank").asInt())
        .isEqualTo(1);
    // Too fast.
    assertThat(visitor.get(find + "&score=15&durationMs=1000").json().get("rank").isNull())
        .isTrue();
    assertThat(visitor.get(find + "&score=16&durationMs=90000").status()).isEqualTo(400);
    assertThat(visitor.get(place + "&game=other&score=1&durationMs=90000").status()).isEqualTo(400);
    // A map has none, also as pages opened before the change ask about it.
    assertThat(
            visitor.get(place + "&game=fill&score=9&durationMs=90000").json().get("rank").isNull())
        .isTrue();
    assertThat(visitor.get(place + "&found=9&durationMs=90000").json().get("rank").isNull())
        .isTrue();
  }

  @Test
  void leavesAHiddenPlayerOutButTellsThemTheirPlace() {
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :name")
        .param("name", name)
        .update();
    String shown = saveAsAnother(find("no", counties, 0, 2000));
    JsonNode saved = saveFind(find("no", counties, 1, 2000)).json();
    assertThat(saved.at("/place/rank").asInt()).isEqualTo(2);
    assertThat(namesOn("no")).containsExactly(shown);
  }

  @Test
  void keepsTheBestPerCountryAndGame() {
    saveFill(fill("no", 30, "NO-03"));
    saveFill(fill("no", 90, "NO-03", "NO-46"));
    browser.post("/api/area-results/find", find(states, 0));
    JsonNode bests = browser.get("/api/area-results/mine/bests").json().get("bests");
    assertThat(bests).hasSize(2);
    assertThat(bests.at("/0/country").asString()).isEqualTo("no");
    assertThat(bests.at("/0/played").asInt()).isEqualTo(2);
    assertThat(bests.at("/0/best/score").asInt()).isEqualTo(2);
    assertThat(bests.at("/1/game").asString()).isEqualTo("find");
    assertThat(bests.at("/1/full").asInt()).isEqualTo(1);
    JsonNode mine = browser.get("/api/area-results/mine").json();
    assertThat(mine.get("results")).hasSize(3);
    assertThat(mine.get("next").isNull()).isTrue();
  }

  @Test
  void needsALoginForAllButTheLeaderboard() {
    BrowserClient visitor = new BrowserClient(port);
    assertThat(visitor.get("/api/area-results/mine").status()).isEqualTo(401);
    assertThat(visitor.get("/api/area-results/mine/bests").status()).isEqualTo(401);
    assertThat(visitor.get(BOARD + "?country=no").status()).isEqualTo(200);
  }

  @Test
  void goesWithTheAccount() {
    saveFill(fill("no", 30, "NO-03"));
    assertThat(browser.post("/api/account/delete", Map.of("password", "correct horse")).status())
        .isLessThan(300);
    assertThat(jdbc.sql("SELECT count(*) FROM area_results").query(Long.class).single()).isZero();
  }
}
