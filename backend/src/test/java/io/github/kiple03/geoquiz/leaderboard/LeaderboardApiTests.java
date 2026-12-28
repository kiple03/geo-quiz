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
 * Leaderboards over HTTP (ADR 0014, 0022, 0046). Boards are shared by every player, so each test
 * starts with no rounds at all; other test classes use fresh players and don't depend on rounds
 * left behind. That needs test classes to run one at a time (the default), as they share one
 * database.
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

  /** Today's method of a mode: clicking for the map game, picking for the others. */
  private static String defaultMethod(String modeId) {
    return modeId.equals("map-click") ? "click" : "pick";
  }

  /**
   * Saves a round through the API with the mode's default method: the first {@code right} of {@code
   * questions} answers are right, and it takes {@code seconds}. Returns the 201's body.
   */
  private static JsonNode play(
      BrowserClient browser,
      String modeId,
      List<String> regions,
      int questions,
      int right,
      long seconds) {
    return play(browser, modeId, defaultMethod(modeId), regions, questions, right, seconds);
  }

  private static JsonNode play(
      BrowserClient browser,
      String modeId,
      String method,
      List<String> regions,
      int questions,
      int right,
      long seconds) {
    return play(browser, modeId, method, regions, false, questions, right, seconds);
  }

  private static JsonNode play(
      BrowserClient browser,
      String modeId,
      String method,
      List<String> regions,
      boolean territories,
      int questions,
      int right,
      long seconds) {
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < questions; i++) {
      String target = EUROPE.get(i);
      Map<String, Object> answer = new LinkedHashMap<>();
      answer.put("targetId", target);
      answer.put("answer", i < right ? target : "GBR");
      if (method.equals("type")) answer.put("typed", i < right ? target : "Britain");
      // Each question asked as the one before is answered: the round's time is `seconds`.
      answer.put("askedAt", START.plusMillis(seconds * 1000 * i / questions).toString());
      answer.put("answeredAt", START.plusMillis(seconds * 1000 * (i + 1) / questions).toString());
      answers.add(answer);
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("modeId", modeId);
    body.put("method", method);
    body.put("regions", regions);
    body.put("territories", territories);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(seconds).toString());
    body.put("answers", answers);
    Response response = browser.post("/api/rounds", body);
    assertThat(response.status()).as(response.body()).isEqualTo(201);
    return response.json();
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
    round(userId, modeId, regions, false, score, total, time);
  }

  private void round(
      long userId,
      String modeId,
      List<String> regions,
      boolean territories,
      int score,
      int total,
      Duration time) {
    jdbc.sql(
            """
            INSERT INTO rounds (user_id, client_round_id, mode_id, answer_method, regions,
                                territories, score, total, started_at, finished_at, duration_ms)
            VALUES (:userId, :id, :modeId, :method, CAST(:regions AS text[]), :territories,
                    :score, :total, :startedAt, :finishedAt, :durationMs)
            """)
        .param("territories", territories)
        .param("userId", userId)
        .param("id", UUID.randomUUID())
        .param("modeId", modeId)
        .param("method", defaultMethod(modeId))
        .param("regions", regions.toArray(String[]::new))
        .param("score", score)
        .param("total", total)
        .param("startedAt", OffsetDateTime.ofInstant(START, ZoneOffset.UTC))
        .param("finishedAt", OffsetDateTime.ofInstant(START.plus(time), ZoneOffset.UTC))
        .param("durationMs", time.toMillis())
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

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");

    assertThat(board.get("modeId").asString()).isEqualTo("map-click");
    assertThat(board.get("method").asString()).isEqualTo("click");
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

    JsonNode europe = board(browser, "/api/leaderboards/map-click?method=click&region=Europe");
    JsonNode world = board(browser, "/api/leaderboards/map-click?method=click");

    assertThat(europe.get("region").asString()).isEqualTo("Europe");
    assertThat(usernames(europe)).containsExactly(name);
    assertThat(usernames(world)).isEmpty();
  }

  /** Outlines has one leaderboard: naming, picking from four (ADR 0076). */
  @Test
  void aWayToPlayWithoutALeaderboardIsSavedButRankedNowhere() {
    String name = uniqueName();
    BrowserClient browser = registered(name);

    assertThat(play(browser, "outline-pick", List.of(), 10, 10, 20).get("place").isNull()).isTrue();
    assertThat(
            play(browser, "outline-name", "type", List.of(), false, 10, 10, 20)
                .get("place")
                .isNull())
        .isTrue();
    JsonNode first = board(browser, "/api/leaderboards");
    assertThat(first.get("boards").values())
        .extracting(b -> b.get("modeId").asString())
        .doesNotContain("outline-name", "outline-pick");
    assertThat(browser.get("/api/leaderboards/outline-pick?method=pick").status()).isEqualTo(400);
    assertThat(browser.get("/api/leaderboards/outline-name?method=type").status()).isEqualTo(400);
    Response place =
        browser.get("/api/leaderboards/outline-pick/place?method=pick&score=10&durationMs=20000");
    assertThat(place.json().get("rank").isNull()).isTrue();

    assertThat(play(browser, "outline-name", List.of(), 10, 10, 20).get("place").isNull())
        .isFalse();
    assertThat(usernames(board(browser, "/api/leaderboards/outline-name?method=pick")))
        .containsExactly(name);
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

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");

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

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");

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

    JsonNode mine = board(browser, "/api/leaderboards/map-click?method=click");
    JsonNode anonymous = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");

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

    JsonNode board = board(browser, "/api/leaderboards/map-click?method=click");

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
    Response response =
        new BrowserClient(port).get("/api/leaderboards/map-click?method=click&region=Antarctic");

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

    JsonNode board = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");

    assertThat(board.get("entries").values())
        .extracting(e -> e.get("rank").asInt(), e -> e.get("username").asString())
        .containsExactly(tuple(1, savedFirst), tuple(1, fasterSavedLater), tuple(3, slower));
    assertThat(board.get("entries").get(1).get("durationMs").asLong()).isEqualTo(20_010L);
  }

  @Test
  void eachAnswerMethodHasItsOwnBoard() {
    String clicker = uniqueName();
    play(registered(clicker), "map-click", List.of(), 10, 10, 20);
    String typist = uniqueName();
    play(registered(typist), "map-click", "type", List.of(), 10, 10, 30);

    JsonNode clicking = board(new BrowserClient(port), "/api/leaderboards/map-click?method=click");
    JsonNode typing = board(new BrowserClient(port), "/api/leaderboards/map-click?method=type");

    assertThat(usernames(clicking)).containsExactly(clicker);
    assertThat(usernames(typing)).containsExactly(typist);
    assertThat(typing.get("method").asString()).isEqualTo("type");
  }

  /** ADR 0046: rounds with territories are on no board; an old link asking for them gets none. */
  @Test
  void roundsWithTerritoriesAreOnNoBoard() {
    String countriesOnly = uniqueName();
    round(
        player(countriesOnly),
        "map-click",
        List.of("Oceania"),
        false,
        10,
        10,
        Duration.ofSeconds(20));
    round(
        player(uniqueName()), "map-click", List.of("Oceania"), true, 10, 10, Duration.ofSeconds(9));
    round(player(uniqueName()), "map-click", List.of(), true, 10, 10, Duration.ofSeconds(9));

    BrowserClient browser = new BrowserClient(port);
    JsonNode oceania = board(browser, "/api/leaderboards/map-click?method=click&region=Oceania");
    JsonNode oldLink =
        board(browser, "/api/leaderboards/map-click?method=click&region=Oceania&territories=true");

    assertThat(usernames(oceania)).containsExactly(countriesOnly);
    assertThat(usernames(oldLink)).containsExactly(countriesOnly);
    assertThat(oceania.has("territories")).isFalse();
    assertThat(usernames(board(browser, "/api/leaderboards/map-click?method=click"))).isEmpty();
    assertThat(board(browser, "/api/leaderboards").get("boards").values()).isEmpty();
  }

  /** ADR 0063. */
  @Test
  void theFirstPageHasEachWorldBoardsTopThreeAndThePlayersOwnEntry() {
    List<String> top = List.of(uniqueName(), uniqueName(), uniqueName());
    for (int i = 0; i < top.size(); i++) {
      perfectRound(player(top.get(i)), Duration.ofSeconds(10 + i));
    }
    perfectRound(player(uniqueName()), Duration.ofSeconds(15));
    round(player(uniqueName()), "capital", List.of(), 9, 10, Duration.ofSeconds(30));
    // Not on a world board: a region, too few questions.
    round(player(uniqueName()), "flag-pick", List.of("Europe"), 10, 10, Duration.ofSeconds(9));
    round(player(uniqueName()), "flag-name", List.of(), 9, 9, Duration.ofSeconds(9));
    String me = uniqueName();
    BrowserClient browser = registered(me);
    play(browser, "map-click", List.of(), 10, 8, 20);
    // In the top of this one: not told twice.
    play(browser, "capital", List.of(), 10, 8, 20);

    JsonNode mine = board(browser, "/api/leaderboards").get("boards");
    JsonNode anyone = board(new BrowserClient(port), "/api/leaderboards").get("boards");

    assertThat(mine.values())
        .extracting(
            b -> b.get("modeId").asString(),
            b -> b.get("method").asString(),
            b -> b.get("players").asInt(),
            b -> b.get("top").size())
        .containsExactly(tuple("capital", "pick", 2, 2), tuple("map-click", "click", 5, 3));
    JsonNode map = mine.get(1);
    assertThat(map.get("top").values())
        .extracting(e -> e.get("rank").asInt(), e -> e.get("username").asString())
        .containsExactly(tuple(1, top.get(0)), tuple(2, top.get(1)), tuple(3, top.get(2)));
    assertThat(map.at("/top/0/durationMs").asLong()).isEqualTo(10_000);
    assertThat(map.at("/you/rank").asInt()).isEqualTo(5);
    assertThat(map.at("/you/username").asString()).isEqualTo(me);
    assertThat(mine.at("/0/top/1/username").asString()).isEqualTo(me);
    assertThat(mine.get(0).get("you").isNull()).isTrue();
    assertThat(anyone.get(1).get("you").isNull()).isTrue();
  }

  @Test
  void aHiddenPlayerIsLeftOutOfTheFirstPageAndHasNoRanks() {
    perfectRound(player(uniqueName()), Duration.ofSeconds(10));
    String hidden = uniqueName();
    BrowserClient browser = registered(hidden);
    play(browser, "map-click", List.of(), 10, 10, 5);
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :username")
        .param("username", hidden)
        .update();

    JsonNode map = board(browser, "/api/leaderboards").get("boards").get(0);

    assertThat(map.get("players").asInt()).isEqualTo(1);
    assertThat(map.at("/top/0/username").asString()).isNotEqualTo(hidden);
    assertThat(map.get("you").isNull()).isTrue();
    assertThat(ranks(browser, "map-click", "click")).isEmpty();
  }

  /** The player's ranks on a game's boards, as "region rank". */
  private List<String> ranks(BrowserClient browser, String modeId, String method) {
    return board(browser, "/api/leaderboards/" + modeId + "/mine?method=" + method)
        .get("ranks")
        .values()
        .stream()
        .map(r -> r.get("region").asString("world") + " " + r.get("rank").asInt())
        .toList();
  }

  /** ADR 0063: also below the top that a board shows. */
  @Test
  void tellsThePlayersRankOnTheWorldAndEachRegion() {
    for (int i = 0; i < LeaderboardService.TOP + 1; i++) {
      perfectRound(player(uniqueName()), Duration.ofSeconds(10));
    }
    String me = uniqueName();
    BrowserClient browser = registered(me);
    play(browser, "map-click", List.of(), 10, 9, 20);
    play(browser, "map-click", List.of("Europe"), 10, 9, 20);
    // On other boards, or none.
    play(browser, "map-click", "type", List.of(), 10, 10, 20);
    play(browser, "capital", List.of("Europe"), 10, 10, 20);
    play(browser, "map-click", "click", List.of("Europe"), true, 10, 10, 9);
    play(browser, "map-click", List.of("Africa", "Europe"), 10, 9, 20);
    round(player(uniqueName()), "map-click", List.of("Asia"), 10, 10, Duration.ofSeconds(9));

    assertThat(ranks(browser, "map-click", "click"))
        .containsExactly("world " + (LeaderboardService.TOP + 2), "Europe 1");
    assertThat(ranks(browser, "map-click", "type")).containsExactly("world 1");
    assertThat(ranks(browser, "flag-name", "pick")).isEmpty();
    assertThat(browser.get("/api/leaderboards/chess/mine?method=pick").status()).isEqualTo(400);
    assertThat(browser.get("/api/leaderboards/capital/mine").status()).isEqualTo(400);
    assertThat(
            new BrowserClient(port).get("/api/leaderboards/map-click/mine?method=click").status())
        .isEqualTo(401);
  }

  @Test
  void theMethodIsRequiredAndMustBeTheModes() {
    BrowserClient browser = new BrowserClient(port);
    Response none = browser.get("/api/leaderboards/map-click");
    Response notOffered = browser.get("/api/leaderboards/flag-pick?method=type");
    Response unknown = browser.get("/api/leaderboards/capital?method=shout");

    assertThat(none.status()).isEqualTo(400);
    assertThat(none.json().get("errors").get("method").asString()).isEqualTo("is required");
    for (Response response : List.of(notOffered, unknown)) {
      assertThat(response.status()).isEqualTo(400);
      assertThat(response.json().get("errors").get("method").asString())
          .isEqualTo("is not an answer method of this game mode");
    }
  }

  @Test
  void savingARoundTellsThePlayersPlaceOnItsBoard() {
    perfectRound(player(uniqueName()), Duration.ofSeconds(10));
    perfectRound(player(uniqueName()), Duration.ofSeconds(40));
    BrowserClient browser = registered(uniqueName());

    JsonNode first = play(browser, "map-click", List.of(), 10, 10, 20).get("place");
    JsonNode slower = play(browser, "map-click", List.of(), 10, 10, 30).get("place");

    assertThat(first.get("region").isNull()).isTrue();
    assertThat(first.get("rank").asInt()).isEqualTo(2);
    assertThat(first.get("players").asInt()).isEqualTo(3);
    assertThat(first.get("thisRound").asBoolean()).isTrue();
    // Still second, with the earlier round.
    assertThat(slower.get("rank").asInt()).isEqualTo(2);
    assertThat(slower.get("thisRound").asBoolean()).isFalse();
  }

  @Test
  void aRegionsPlaceNamesTheRegion() {
    JsonNode place =
        play(registered(uniqueName()), "map-click", List.of("Europe"), 10, 9, 20).get("place");

    assertThat(place.get("region").asString()).isEqualTo("Europe");
    assertThat(place.get("rank").asInt()).isEqualTo(1);
    assertThat(place.get("players").asInt()).isEqualTo(1);
  }

  @Test
  void aRoundOnNoBoardHasNoPlace() {
    BrowserClient browser = registered(uniqueName());

    JsonNode twoRegions = play(browser, "map-click", List.of("Africa", "Europe"), 10, 10, 20);
    JsonNode nineQuestions = play(browser, "map-click", List.of(), 9, 9, 20);
    JsonNode tooFast = play(browser, "map-click", List.of(), 10, 10, 4);
    JsonNode territories = play(browser, "map-click", "click", List.of(), true, 10, 10, 20);

    for (JsonNode saved : List.of(twoRegions, nineQuestions, tooFast, territories)) {
      assertThat(saved.has("place")).isTrue();
      assertThat(saved.get("place").isNull()).isTrue();
    }
  }

  /** A hidden player isn't told (ADR 0014): they get the place they would have. */
  @Test
  void aHiddenPlayerIsToldThePlaceTheyWouldHave() {
    perfectRound(player(uniqueName()), Duration.ofSeconds(10));
    String hidden = uniqueName();
    BrowserClient browser = registered(hidden);
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :username")
        .param("username", hidden)
        .update();

    JsonNode place = play(browser, "map-click", List.of(), 10, 10, 20).get("place");

    assertThat(place.get("rank").asInt()).isEqualTo(2);
    assertThat(place.get("players").asInt()).isEqualTo(2);
    assertThat(usernames(board(browser, "/api/leaderboards/map-click?method=click")))
        .doesNotContain(hidden);
  }

  /** A repeat of a saved round (200) also says where the player stands now. */
  @Test
  void aRepeatedSaveTellsThePlaceNow() {
    BrowserClient browser = registered(uniqueName());
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < 10; i++) {
      answers.add(
          Map.of(
              "targetId", EUROPE.get(i),
              "answer", EUROPE.get(i),
              "askedAt", START.plusSeconds(2L * i).toString(),
              "answeredAt", START.plusSeconds(2L * (i + 1)).toString()));
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("modeId", "map-click");
    body.put("method", "click");
    body.put("regions", List.of());
    body.put("territories", false);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(20).toString());
    body.put("answers", answers);
    assertThat(browser.post("/api/rounds", body).status()).isEqualTo(201);
    perfectRound(player(uniqueName()), Duration.ofSeconds(10));

    Response again = browser.post("/api/rounds", body);

    assertThat(again.status()).isEqualTo(200);
    assertThat(again.json().get("place").get("rank").asInt()).isEqualTo(2);
    assertThat(again.json().get("place").get("thisRound").asBoolean()).isTrue();
  }

  private Response wouldBe(String query) {
    return new BrowserClient(port).get("/api/leaderboards/map-click/place?method=click" + query);
  }

  private JsonNode rankFor(String query) {
    Response response = wouldBe(query);
    assertThat(response.status()).as(response.body()).isEqualTo(200);
    return response.json().get("rank");
  }

  @Test
  void tellsAnyoneWhereARoundWouldRank() {
    assertThat(rankFor("&score=3&durationMs=90000").asInt()).as("empty board").isEqualTo(1);

    long ann = player(uniqueName());
    perfectRound(ann, Duration.ofSeconds(20));
    perfectRound(ann, Duration.ofSeconds(21)); // only her best counts
    perfectRound(player(uniqueName()), Duration.ofSeconds(30));
    round(player(uniqueName()), "map-click", List.of(), 9, 10, Duration.ofSeconds(10));
    long hidden = player(uniqueName());
    perfectRound(hidden, Duration.ofSeconds(15));
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE id = :id")
        .param("id", hidden)
        .update();

    assertThat(rankFor("&score=10&durationMs=19000").asInt()).isEqualTo(1);
    assertThat(rankFor("&score=10&durationMs=20040").asInt()).as("same tenth: a tie").isEqualTo(1);
    assertThat(rankFor("&score=10&durationMs=20060").asInt()).isEqualTo(2);
    assertThat(rankFor("&score=9&durationMs=9000").asInt()).isEqualTo(3);
    assertThat(rankFor("&score=0&durationMs=9000").asInt()).isEqualTo(4);
    assertThat(rankFor("&region=Europe&score=0&durationMs=9000").asInt())
        .as("another board")
        .isEqualTo(1);
  }

  @Test
  void aRoundTooFastToBeRankedHasNoPlace() {
    assertThat(rankFor("&score=10&durationMs=4999").isNull()).isTrue();
    assertThat(rankFor("&score=10&durationMs=5000").asInt()).isEqualTo(1);
  }

  @Test
  void refusesAPlaceForAScoreOrBoardThatCannotBe() {
    Response nothing = wouldBe("");
    assertThat(nothing.status()).isEqualTo(400);
    assertThat(nothing.json().get("errors").has("score")).isTrue();
    assertThat(nothing.json().get("errors").has("durationMs")).isTrue();
    assertThat(wouldBe("&score=11&durationMs=9000").json().get("errors").has("score")).isTrue();
    assertThat(wouldBe("&score=1&durationMs=-1").json().get("errors").has("durationMs")).isTrue();
    assertThat(
            wouldBe("&region=Antarctic&score=1&durationMs=9000").json().get("errors").has("region"))
        .isTrue();
  }
}
