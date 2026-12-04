package io.github.kiple03.geoquiz.leaderboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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

/**
 * Leaderboards over HTTP (ADR 0014). Boards are shared by every player, so each test starts with no
 * rounds at all; other test classes use fresh players and don't depend on rounds left behind. That
 * needs test classes to run one at a time (the default), as they share one database.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class LeaderboardApiTests {

  private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

  /** Ten countries in Europe, so a round on them fits both the world and Europe. */
  private static final List<String> EUROPE =
      List.of("FRA", "DEU", "ITA", "ESP", "PRT", "NLD", "BEL", "AUT", "CHE", "POL");

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;

  @BeforeEach
  void noRounds() {
    jdbc.sql("DELETE FROM rounds").update();
  }

  private static String uniqueName() {
    return "l" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  private BrowserClient registered(String username) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(username, "correct horse");
    return browser;
  }

  /**
   * Saves a round through the API: the first {@code right} of {@code questions} answers are right,
   * and it takes {@code seconds}.
   */
  private static void play(
      BrowserClient browser,
      String modeId,
      List<String> regions,
      int questions,
      int right,
      long seconds) {
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < questions; i++) {
      String target = EUROPE.get(i);
      answers.add(
          Map.of(
              "targetId",
              target,
              "answer",
              i < right ? target : "GBR",
              "answeredAt",
              START.plusMillis(seconds * 1000 * (i + 1) / questions).toString()));
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("modeId", modeId);
    body.put("regions", regions);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(seconds).toString());
    body.put("answers", answers);
    Response response = browser.post("/api/rounds", body);
    assertThat(response.status()).as(response.body()).isEqualTo(201);
  }

  /** A player added straight to the database: much faster than registering (no bcrypt). */
  private long player(String username) {
    return jdbc.sql(
            "INSERT INTO users (username, password_hash) VALUES (:username, 'x') RETURNING id")
        .param("username", username)
        .query(Long.class)
        .single();
  }

  /** A round added straight to the database, with the times and score given. */
  private void round(
      long userId, String modeId, List<String> regions, int score, int total, Duration time) {
    jdbc.sql(
            """
            INSERT INTO rounds (user_id, client_round_id, mode_id, regions, score, total,
                                started_at, finished_at)
            VALUES (:userId, :id, :modeId, CAST(:regions AS text[]), :score, :total,
                    :startedAt, :finishedAt)
            """)
        .param("userId", userId)
        .param("id", UUID.randomUUID())
        .param("modeId", modeId)
        .param("regions", regions.toArray(String[]::new))
        .param("score", score)
        .param("total", total)
        .param("startedAt", OffsetDateTime.ofInstant(START, ZoneOffset.UTC))
        .param("finishedAt", OffsetDateTime.ofInstant(START.plus(time), ZoneOffset.UTC))
        .update();
  }

  private void perfectRound(long userId, Duration time) {
    round(userId, "map-click", List.of(), 10, 10, time);
  }

  private JsonNode board(BrowserClient browser, String path) {
    Response response = browser.get(path);
    assertThat(response.status()).as(response.body()).isEqualTo(200);
    return response.json();
  }

  private static List<String> usernames(JsonNode board) {
    return board.get("entries").values().stream().map(e -> e.get("username").asString()).toList();
  }

  @Test
  void ranksEachPlayersBestRoundByScoreThenTimeThenFirstSaved() {
    String slow = uniqueName();
    String fast = uniqueName();
    String tiedLater = uniqueName();
    String nine = uniqueName();
    BrowserClient slowPlayer = registered(slow);
    play(slowPlayer, "map-click", List.of(), 10, 9, 15);
    play(slowPlayer, "map-click", List.of(), 10, 10, 30);
    play(registered(fast), "map-click", List.of(), 10, 10, 20);
    play(registered(tiedLater), "map-click", List.of(), 10, 10, 20);
    play(registered(nine), "map-click", List.of(), 10, 9, 10);

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click");

    assertThat(board.get("modeId").asString()).isEqualTo("map-click");
    assertThat(board.get("region").isNull()).isTrue();
    assertThat(board.get("entries").values())
        .extracting(
            e -> e.get("rank").asInt(),
            e -> e.get("username").asString(),
            e -> e.get("score").asInt(),
            e -> e.get("total").asInt(),
            e -> e.get("durationMs").asLong())
        .containsExactly(
            tuple(1, fast, 10, 10, 20_000L),
            tuple(1, tiedLater, 10, 10, 20_000L),
            tuple(3, slow, 10, 10, 30_000L),
            tuple(4, nine, 9, 10, 10_000L));
    assertThat(board.get("entries").get(0).has("savedAt")).isTrue();
    assertThat(board.get("you").isNull()).isTrue();
  }

  @Test
  void aRegionHasItsOwnBoard() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    play(browser, "map-click", List.of("Europe"), 10, 10, 20);

    JsonNode europe = board(browser, "/api/leaderboards/map-click?region=Europe");
    JsonNode world = board(browser, "/api/leaderboards/map-click");

    assertThat(europe.get("region").asString()).isEqualTo("Europe");
    assertThat(usernames(europe)).containsExactly(name);
    assertThat(usernames(world)).isEmpty();
  }

  @Test
  void onlyRoundsThatCountAreRanked() {
    long other = player(uniqueName());
    round(other, "flag-pick", List.of(), 10, 10, Duration.ofSeconds(20));
    long twoRegions = player(uniqueName());
    round(twoRegions, "map-click", List.of("Africa", "Europe"), 10, 10, Duration.ofSeconds(20));
    long short9 = player(uniqueName());
    round(short9, "map-click", List.of(), 9, 9, Duration.ofSeconds(20));
    long tooFast = player(uniqueName());
    round(tooFast, "map-click", List.of(), 10, 10, Duration.ofMillis(4_999));
    String justFastEnough = uniqueName();
    perfectRound(player(justFastEnough), Duration.ofSeconds(5));

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click");

    assertThat(usernames(board)).containsExactly(justFastEnough);
  }

  @Test
  void hiddenPlayersAreOnNoBoard() {
    String hidden = uniqueName();
    perfectRound(player(hidden), Duration.ofSeconds(10));
    String shown = uniqueName();
    perfectRound(player(shown), Duration.ofSeconds(20));
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :username")
        .param("username", hidden)
        .update();

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click");

    assertThat(usernames(board)).containsExactly(shown);
    assertThat(board.get("entries").get(0).get("rank").asInt()).isEqualTo(1);
  }

  @Test
  void showsTheTopAndThePlayersOwnEntryBelowIt() {
    for (int i = 0; i < LeaderboardService.TOP; i++) {
      perfectRound(player(uniqueName()), Duration.ofSeconds(10 + i));
    }
    String me = uniqueName();
    BrowserClient browser = registered(me);
    play(browser, "map-click", List.of(), 10, 9, 20);

    JsonNode mine = board(browser, "/api/leaderboards/map-click");
    JsonNode anonymous = board(new BrowserClient(port), "/api/leaderboards/map-click");

    assertThat(mine.get("entries").size()).isEqualTo(LeaderboardService.TOP);
    assertThat(usernames(mine)).doesNotContain(me);
    JsonNode you = mine.get("you");
    assertThat(you.get("username").asString()).isEqualTo(me);
    assertThat(you.get("rank").asInt()).isEqualTo(LeaderboardService.TOP + 1);
    assertThat(anonymous.get("you").isNull()).isTrue();
    assertThat(usernames(anonymous)).isEqualTo(usernames(mine));
  }

  @Test
  void aPlayerInTheTopHasNoSeparateEntry() {
    String me = uniqueName();
    BrowserClient browser = registered(me);
    play(browser, "map-click", List.of(), 10, 10, 20);

    JsonNode board = board(browser, "/api/leaderboards/map-click");

    assertThat(usernames(board)).containsExactly(me);
    assertThat(board.get("you").isNull()).isTrue();
  }

  @Test
  void anUnknownModeOrRegionIsA400() {
    Response response = new BrowserClient(port).get("/api/leaderboards/chess?region=Atlantis");

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("modeId").asString())
        .isEqualTo("is not a known game mode");
    assertThat(response.json().get("errors").get("region").asString())
        .isEqualTo("is not a region with a leaderboard");
  }

  /** Antarctic has 4 countries: no round there has the questions a board needs. */
  @Test
  void aRegionWithTooFewCountriesHasNoBoard() {
    Response response = new BrowserClient(port).get("/api/leaderboards/map-click?region=Antarctic");

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("region").asString())
        .isEqualTo("is not a region with a leaderboard");
  }

  /** The board shows tenths of a second: times that look the same share a rank. */
  @Test
  void timesInTheSameTenthOfASecondShareARankAndKeepTheFirstSaved() {
    String savedFirst = uniqueName();
    perfectRound(player(savedFirst), Duration.ofMillis(20_040));
    // 30 ms faster, but shown as the same 20.0 s.
    String fasterSavedLater = uniqueName();
    perfectRound(player(fasterSavedLater), Duration.ofMillis(20_010));
    String slower = uniqueName();
    perfectRound(player(slower), Duration.ofMillis(20_060));

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click");

    assertThat(board.get("entries").values())
        .extracting(e -> e.get("rank").asInt(), e -> e.get("username").asString())
        .containsExactly(tuple(1, savedFirst), tuple(1, fasterSavedLater), tuple(3, slower));
    assertThat(board.get("entries").get(1).get("durationMs").asLong()).isEqualTo(20_010L);
  }
}
