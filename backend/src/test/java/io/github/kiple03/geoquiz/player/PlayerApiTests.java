package io.github.kiple03.geoquiz.player;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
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

/**
 * Players' pages over HTTP (ADR 0060). They tell places on boards every player shares, so each test
 * starts without rounds or maps, like LeaderboardApiTests.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class PlayerApiTests {

  private static final OffsetDateTime START =
      OffsetDateTime.ofInstant(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);

  private static final List<String> EUROPE =
      List.of("FRA", "DEU", "ITA", "ESP", "PRT", "NLD", "BEL", "AUT", "CHE", "POL");

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;

  @BeforeEach
  void nothingPlayed() {
    jdbc.sql("DELETE FROM rounds").update();
    jdbc.sql("DELETE FROM fill_results").update();
  }

  private static String uniqueName() {
    return "P" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  /** A player added straight to the database, with a confirmed address. */
  private long player(String username) {
    return jdbc.sql(
            """
            INSERT INTO users (username, password_hash, email, created_at)
            VALUES (:username, 'x', :email, '2026-12-11T23:30:00Z') RETURNING id
            """)
        .param("username", username)
        .param("email", username + "@example.com")
        .query(Long.class)
        .single();
  }

  private long idOf(String username) {
    return jdbc.sql("SELECT id FROM users WHERE username = :username")
        .param("username", username)
        .query(Long.class)
        .single();
  }

  private void hide(String username) {
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :username")
        .param("username", username)
        .update();
  }

  /** A round of the ten countries, the first {@code right} of them right. */
  private void round(
      long userId, String mode, String method, List<String> regions, int right, long millis) {
    round(userId, mode, method, regions, false, right, millis);
  }

  private void round(
      long userId,
      String mode,
      String method,
      List<String> regions,
      boolean territories,
      int right,
      long millis) {
    long id =
        jdbc.sql(
                """
                INSERT INTO rounds (user_id, client_round_id, mode_id, answer_method, regions,
                                    territories, score, total, started_at, finished_at, duration_ms)
                VALUES (:userId, :round, :mode, :method, CAST(:regions AS text[]), :territories,
                        :score, 10, :start, :end, :millis) RETURNING id
                """)
            .param("userId", userId)
            .param("round", UUID.randomUUID())
            .param("mode", mode)
            .param("method", method)
            .param("regions", regions.toArray(String[]::new))
            .param("territories", territories)
            .param("score", right)
            .param("start", START)
            .param("end", START.plusMinutes(5))
            .param("millis", millis)
            .query(Long.class)
            .single();
    for (int i = 0; i < 10; i++) {
      jdbc.sql(
              """
              INSERT INTO round_answers (round_id, position, target_id, answer, correct,
                                         asked_at, answered_at)
              VALUES (:id, :position, :target, :answer, :correct, :asked, :answered)
              """)
          .param("id", id)
          .param("position", i)
          .param("target", EUROPE.get(i))
          .param("answer", i < right ? EUROPE.get(i) : "GBR")
          .param("correct", i < right)
          .param("asked", START.plusSeconds(i))
          .param("answered", START.plusSeconds(i + 1))
          .update();
    }
  }

  private void map(long userId, String region, boolean hard, int found, int total) {
    jdbc.sql(
            """
            INSERT INTO fill_results (user_id, client_result_id, region, hard, found, total,
                                      duration_ms, started_at, finished_at, found_ids)
            VALUES (:userId, :id, :region, :hard, :found, :total, 600000, :start, :end, array_fill('FRA'::text, ARRAY[:found]))
            """)
        .param("userId", userId)
        .param("id", UUID.randomUUID())
        .param("region", region)
        .param("hard", hard)
        .param("found", found)
        .param("total", total)
        .param("start", START)
        .param("end", START.plusMinutes(10))
        .update();
  }

  private Response get(String username) {
    return new BrowserClient(port).get("/api/players/" + username);
  }

  private JsonNode page(String username) {
    Response response = get(username);
    assertThat(response.status()).as(response.body()).isEqualTo(200);
    return response.json();
  }

  /** "map-click click Oceania 1/21" per place, sorted. */
  private static List<String> places(JsonNode page) {
    List<String> places = new ArrayList<>();
    for (JsonNode p : page.get("places")) {
      places.add(
          "%s %s %s %d/%d"
              .formatted(
                  p.get("modeId").asString(),
                  p.get("method").asString(),
                  p.get("region").isNull() ? "world" : p.get("region").asString(),
                  p.get("rank").asInt(),
                  p.get("players").asInt()));
    }
    return places.stream().sorted().toList();
  }

  private static List<String> ids(JsonNode list) {
    List<String> ids = new ArrayList<>();
    list.forEach(id -> ids.add(id.asString()));
    return ids;
  }

  /** Every field in the answer, by its path. */
  private static void fields(String path, JsonNode node, Set<String> found) {
    if (node.isObject()) {
      node.properties().forEach(e -> fields(path + "." + e.getKey(), e.getValue(), found));
    } else if (node.isArray() && !node.isEmpty()) {
      node.forEach(child -> fields(path + "[]", child, found));
    } else {
      found.add(path.substring(1));
    }
  }

  @Test
  void holdsWhatThePageShowsAndNothingElse() {
    String name = uniqueName();
    long id = player(name);
    round(id, "map-click", "click", List.of(), 10, 20_000);
    round(id, "capital", "type", List.of("Europe"), 9, 30_000);
    map(id, null, false, 50, 197);
    BrowserClient viewer = new BrowserClient(port);
    viewer.register(uniqueName(), "correct horse");

    Response response = viewer.get("/api/players/" + name);

    assertThat(response.status()).isEqualTo(200);
    Set<String> fields = new TreeSet<>();
    fields("", response.json(), fields);
    // A new field here is public: it needs a reason, and a line on the privacy page.
    assertThat(fields)
        .containsExactlyInAnyOrder(
            "username",
            "since",
            "rounds",
            "perfectRounds",
            "globe.countries.discovered",
            "globe.countries.spotted[]",
            "globe.capitals.discovered",
            "globe.capitals.spotted[]",
            "globe.flags.discovered",
            "globe.flags.spotted",
            "places[].modeId",
            "places[].method",
            "places[].region",
            "places[].rank",
            "places[].players",
            "fillPlaces[].region",
            "fillPlaces[].hard",
            "fillPlaces[].rank",
            "fillPlaces[].players",
            "ahead.countries",
            "ahead.capitals",
            "ahead.flags");
    // The day only, and no address.
    assertThat(response.json().get("since").asString()).isEqualTo("2026-12-11");
    assertThat(response.body()).doesNotContain("@", "example.com", "T23:30", "\"" + id + "\"");
    assertThat(response.json().get("rounds").asInt()).isEqualTo(2);
    assertThat(response.json().get("perfectRounds").asInt()).isEqualTo(1);
  }

  @Test
  void isFoundWhateverTheCaseAndNamedAsRegistered() {
    String name = uniqueName();
    player(name);
    assertThat(page(name.toUpperCase()).get("username").asString()).isEqualTo(name);
    assertThat(page(name.toLowerCase()).get("username").asString()).isEqualTo(name);
    assertThat(places(page(name))).isEmpty();
  }

  @Test
  void aHiddenPlayerIsAnsweredExactlyLikeOneThatDoesNotExist() {
    String hidden = uniqueName();
    round(player(hidden), "map-click", "click", List.of(), 10, 20_000);
    hide(hidden);
    String nobody = uniqueName();

    Response forHidden = get(hidden);
    Response forNobody = get(nobody);

    assertThat(forHidden.status()).isEqualTo(404);
    assertThat(forNobody.status()).isEqualTo(404);
    assertThat(forHidden.raw().headers().firstValue("Content-Type").orElseThrow())
        .startsWith("application/problem+json");
    assertThat(forHidden.body().replace(hidden, "NAME"))
        .isEqualTo(forNobody.body().replace(nobody, "NAME"));
    // Nor by another spelling, nor to someone logged in.
    assertThat(get(hidden.toLowerCase()).status()).isEqualTo(404);
    BrowserClient viewer = new BrowserClient(port);
    viewer.register(uniqueName(), "correct horse");
    assertThat(viewer.get("/api/players/" + hidden).status()).isEqualTo(404);
  }

  @Test
  void aHiddenPlayerDoesNotCountInTheOthersPlaces() {
    String name = uniqueName();
    round(player(name), "map-click", "click", List.of(), 9, 20_000);
    String better = uniqueName();
    long betterId = player(better);
    round(betterId, "map-click", "click", List.of(), 10, 20_000);
    map(betterId, null, true, 60, 197);
    assertThat(places(page(name))).containsExactly("map-click click world 2/2");

    hide(better);

    assertThat(places(page(name))).containsExactly("map-click click world 1/1");
  }

  @Test
  void namesThatNoAccountCanHaveFindNobody() {
    String name = "Pi" + uniqueName();
    player(name);
    // PostgreSQL's lower() turns "İ" into "i".
    assertThat(get(name.replace("i", "%C4%B0")).status()).isEqualTo(404);
    assertThat(get("a".repeat(500)).status()).isEqualTo(404);
  }

  @Test
  void eachBoardIsRankedOnItsOwn() {
    String name = uniqueName();
    long id = player(name);
    long other = player(uniqueName());
    round(id, "map-click", "click", List.of(), 8, 20_000);
    round(id, "map-click", "click", List.of(), 9, 20_000);
    round(other, "map-click", "click", List.of(), 10, 20_000);
    round(id, "map-click", "click", List.of("Europe"), 10, 20_000);
    round(other, "map-click", "click", List.of("Europe"), 9, 20_000);
    round(id, "map-click", "type", List.of("Europe"), 5, 20_000);
    // On no board: several regions, with territories, too fast.
    round(id, "flag-pick", "pick", List.of("Europe", "Asia"), 10, 20_000);
    round(id, "flag-pick", "pick", List.of("Asia"), true, 10, 20_000);
    round(id, "flag-pick", "pick", List.of("Africa"), 10, 4_000);
    // A board the player isn't on.
    round(other, "capital", "pick", List.of(), 10, 20_000);

    assertThat(places(page(name)))
        .containsExactly(
            "map-click click Europe 1/2", "map-click click world 2/2", "map-click type Europe 1/1");
    // The same as the board itself says.
    JsonNode board = new BrowserClient(port).get("/api/leaderboards/map-click?method=click").json();
    assertThat(board.get("entries").get(1).get("username").asString()).isEqualTo(name);
  }

  @Test
  void onlyPlacesTheBoardsShowAreTold() {
    for (int i = 0; i < 20; i++) {
      long other = player(uniqueName());
      round(other, "map-click", "click", List.of(), 10, 20_000 + i * 100);
      map(other, null, false, 100 + i, 197);
    }
    String name = uniqueName();
    long id = player(name);
    round(id, "map-click", "click", List.of(), 9, 20_000);
    map(id, null, false, 50, 197);

    assertThat(places(page(name))).isEmpty();
    assertThat(page(name).get("fillPlaces")).isEmpty();
  }

  @Test
  void fillTheMapHasAPlaceForEachRegionAndMap() {
    String name = uniqueName();
    long id = player(name);
    long other = player(uniqueName());
    map(id, null, false, 60, 197);
    map(other, null, false, 70, 197);
    map(id, "Europe", true, 40, 46);
    // From when the region had another size (ADR 0054).
    map(id, "Asia", false, 40, 47);

    List<String> places = new ArrayList<>();
    for (JsonNode p : page(name).get("fillPlaces")) {
      places.add(
          "%s %s %d/%d"
              .formatted(
                  p.get("region").isNull() ? "world" : p.get("region").asString(),
                  p.get("hard").asBoolean(),
                  p.get("rank").asInt(),
                  p.get("players").asInt()));
    }
    assertThat(places).containsExactlyInAnyOrder("world false 2/2", "Europe true 1/1");
  }

  @Test
  void aLoggedInViewerIsToldHowFarAheadThePlayerIs() {
    String name = uniqueName();
    long id = player(name);
    for (int i = 0; i < 2; i++) {
      round(id, "map-click", "click", List.of(), 6, 20_000);
      round(id, "flag-pick", "pick", List.of(), 1, 20_000);
    }
    String viewerName = uniqueName();
    BrowserClient viewer = new BrowserClient(port);
    viewer.register(viewerName, "correct horse");
    long viewerId = idOf(viewerName);
    round(viewerId, "map-click", "click", List.of(), 5, 20_000);
    round(viewerId, "map-click", "click", List.of(), 4, 20_000);

    JsonNode page = viewer.get("/api/players/" + name).json();

    assertThat(ids(page.get("globe").get("countries").get("discovered"))).hasSize(6);
    // Six discovered; of those the viewer has four, and one only spotted.
    assertThat(page.get("ahead").get("countries").asInt()).isEqualTo(2);
    assertThat(page.get("ahead").get("capitals").asInt()).isZero();
    assertThat(page.get("ahead").get("flags").asInt()).isEqualTo(1);

    assertThat(page(name).get("ahead").isNull()).isTrue();
    assertThat(viewer.get("/api/players/" + viewerName).json().get("ahead").isNull()).isTrue();
  }

  @Test
  void onlyReadingIsPublic() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    assertThat(browser.get("/api/players").status()).isEqualTo(401);
    assertThat(browser.get("/api/players/someone/rounds").status()).isEqualTo(401);
    assertThat(browser.post("/api/players/someone", null).status()).isEqualTo(401);
  }
}
