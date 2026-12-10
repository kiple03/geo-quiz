package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.round.RoundRequests.AnswerRequest;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.time.Instant;
import java.time.OffsetDateTime;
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
 * Saving and listing rounds over HTTP (ADR 0012, 0013, 0022). Same context as AuthApiTests, so it
 * shares its database container.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class RoundApiTests {

  private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

  @LocalServerPort private int port;
  @Autowired private RoundRepository rounds;
  @Autowired private JdbcClient jdbc;
  @Autowired private RoundService roundService;

  private BrowserClient browser;

  @BeforeEach
  void loggedIn() {
    browser = new BrowserClient(port);
    browser.register(uniqueName(), "correct horse");
  }

  private static String uniqueName() {
    return "r" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  /** A round as the frontend sends it; a map of fields so tests can change or remove any. */
  private static Map<String, Object> round(String id, List<String> regions, String... pairs) {
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < pairs.length; i += 2) {
      answers.add(
          Map.of(
              "targetId",
              pairs[i],
              "answer",
              pairs[i + 1],
              // Asked as the one before is answered.
              "askedAt",
              START.plusSeconds(i == 0 ? 0 : 10L * (i - 1)).toString(),
              "answeredAt",
              START.plusSeconds(10L * (i + 1)).toString()));
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", id);
    body.put("modeId", "map-click");
    body.put("method", "click");
    body.put("regions", regions);
    body.put("territories", false);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(600).toString());
    body.put("answers", answers);
    return body;
  }

  private static Map<String, Object> europeRound(String id) {
    return round(id, List.of("Europe"), "FRA", "FRA", "DEU", "AUT", "ITA", "ITA");
  }

  /**
   * A round saved while its account is deleted (ADR 0016): the session was checked, then the
   * account went before the insert. Saving for an id no account has hits the same foreign key.
   */
  @Test
  void aRoundSavedForADeletedAccountIsAccountGone() {
    SaveRoundRequest request =
        new SaveRoundRequest(
            UUID.randomUUID(),
            "map-click",
            "click",
            List.of("Europe"),
            false,
            START,
            START.plusSeconds(60),
            List.of(new AnswerRequest("FRA", "FRA", null, START, START.plusSeconds(10))));

    assertThatThrownBy(() -> roundService.save(-1L, request))
        .isInstanceOf(AccountGoneException.class);
  }

  @Test
  void savesARoundWithTheScoreComputedByTheServer() {
    String id = UUID.randomUUID().toString();
    Map<String, Object> body = europeRound(id);
    // Claims the client might add are ignored.
    body.put("score", 99);

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(201);
    JsonNode saved = response.json();
    assertThat(saved.get("id").asString()).isEqualTo(id);
    assertThat(saved.get("modeId").asString()).isEqualTo("map-click");
    assertThat(saved.get("method").asString()).isEqualTo("click");
    assertThat(saved.get("score").asInt()).isEqualTo(2);
    assertThat(saved.get("total").asInt()).isEqualTo(3);
    assertThat(saved.get("startedAt").asString()).isEqualTo("2026-12-01T10:00:00Z");
    assertThat(saved.has("savedAt")).isTrue();

    Round stored =
        rounds.findAll().stream()
            .filter(r -> r.clientRoundId().toString().equals(id))
            .findFirst()
            .orElseThrow();
    assertThat(stored.answers())
        .extracting(Round.Answer::targetId, Round.Answer::answer, Round.Answer::correct)
        .containsExactly(
            tuple("FRA", "FRA", true), tuple("DEU", "AUT", false), tuple("ITA", "ITA", true));
    assertThat(stored.answerMethod()).isEqualTo("click");
    assertThat(stored.answers()).extracting(Round.Answer::typed).containsOnlyNulls();
  }

  /** A typed answer: the client matched the text, or found no country (ADR 0022). */
  @Test
  void savesATypedRoundWithItsTexts() {
    String id = UUID.randomUUID().toString();
    Map<String, Object> body = europeRound(id);
    body.put("modeId", "capital-country");
    body.put("method", "type");
    List<Map<String, Object>> answers = new ArrayList<>();
    answers.add(typedAnswer("FRA", "FRA", "france", 10));
    answers.add(typedAnswer("DEU", null, "Germoney", 20));
    answers.add(typedAnswer("ITA", "ESP", "Spain", 30));
    body.put("answers", answers);

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).as(response.body()).isEqualTo(201);
    assertThat(response.json().get("method").asString()).isEqualTo("type");
    assertThat(response.json().get("score").asInt()).isEqualTo(1);
    Round stored =
        rounds.findAll().stream()
            .filter(r -> r.clientRoundId().toString().equals(id))
            .findFirst()
            .orElseThrow();
    assertThat(stored.answers())
        .extracting(Round.Answer::answer, Round.Answer::typed, Round.Answer::correct)
        .containsExactly(
            tuple("FRA", "france", true),
            tuple(null, "Germoney", false),
            tuple("ESP", "Spain", false));
  }

  private static Map<String, Object> typedAnswer(
      String target, String answer, String typed, long second) {
    Map<String, Object> map = new LinkedHashMap<>();
    map.put("targetId", target);
    map.put("answer", answer);
    map.put("typed", typed);
    map.put("askedAt", START.plusSeconds(second - 1).toString());
    map.put("answeredAt", START.plusSeconds(second).toString());
    return map;
  }

  @Test
  void aMethodTheModeDoesNotOfferIsA400() {
    Map<String, Object> body = europeRound(UUID.randomUUID().toString());
    body.put("modeId", "flag-pick");
    body.put("method", "type");

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").propertyNames()).contains("method");
  }

  @Test
  void regionsAreStoredSorted() {
    Map<String, Object> body =
        round(UUID.randomUUID().toString(), List.of("Europe", "Africa"), "FRA", "KEN");

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(201);
    assertThat(response.json().get("regions").values())
        .extracting(JsonNode::asString)
        .containsExactly("Africa", "Europe");
  }

  @Test
  void sendingTheSameRoundAgainSavesItOnce() {
    String id = UUID.randomUUID().toString();
    assertThat(browser.post("/api/rounds", europeRound(id)).status()).isEqualTo(201);

    Response again = browser.post("/api/rounds", europeRound(id));

    assertThat(again.status()).isEqualTo(200);
    assertThat(again.json().get("score").asInt()).isEqualTo(2);
    assertThat(browser.get("/api/rounds/mine").json().get("rounds").size()).isEqualTo(1);
  }

  /** Round ids are per player: another player's id doesn't reveal or block their round. */
  @Test
  void twoPlayersMayUseTheSameRoundId() {
    String id = UUID.randomUUID().toString();
    assertThat(browser.post("/api/rounds", europeRound(id)).status()).isEqualTo(201);

    BrowserClient other = new BrowserClient(port);
    other.register(uniqueName(), "correct horse");
    Map<String, Object> theirs = round(id, List.of(), "KEN", "KEN");

    Response response = other.post("/api/rounds", theirs);

    assertThat(response.status()).isEqualTo(201);
    assertThat(response.json().get("total").asInt()).isEqualTo(1);
  }

  @Test
  void listsOnlyTheirOwnRoundsNewestFirst() {
    String first = UUID.randomUUID().toString();
    String second = UUID.randomUUID().toString();
    browser.post("/api/rounds", europeRound(first));
    browser.post("/api/rounds", round(second, List.of(), "KEN", "KEN"));

    BrowserClient other = new BrowserClient(port);
    other.register(uniqueName(), "correct horse");
    other.post("/api/rounds", europeRound(UUID.randomUUID().toString()));

    Response response = browser.get("/api/rounds/mine");

    assertThat(response.status()).isEqualTo(200);
    JsonNode list = response.json().get("rounds");
    assertThat(list.values())
        .extracting(r -> r.get("id").asString())
        .containsExactly(second, first);
    assertThat(list.get(0).has("answers")).isFalse();
    assertThat(list.get(0).get("regions").size()).isZero();
    assertThat(list.get(1).get("regions").get(0).asString()).isEqualTo("Europe");
  }

  /** Saves {@code count} one-question rounds; their ids, oldest first. */
  private List<String> saveRounds(int count) {
    List<String> ids = new ArrayList<>();
    for (int i = 0; i < count; i++) {
      String id = UUID.randomUUID().toString();
      assertThat(browser.post("/api/rounds", round(id, List.of(), "FRA", "FRA")).status())
          .isEqualTo(201);
      ids.add(id);
    }
    return ids;
  }

  private static List<String> ids(JsonNode page) {
    return page.get("rounds").values().stream().map(r -> r.get("id").asString()).toList();
  }

  @Test
  void pagesThroughAllRoundsNewestFirst() {
    List<String> saved = saveRounds(RoundService.PAGE_SIZE + 1);
    List<String> newestFirst = saved.reversed();

    JsonNode first = browser.get("/api/rounds/mine").json();
    assertThat(ids(first)).isEqualTo(newestFirst.subList(0, RoundService.PAGE_SIZE));
    assertThat(first.get("next").asString()).isEqualTo(newestFirst.get(RoundService.PAGE_SIZE - 1));

    // A round saved meanwhile doesn't push one onto the next page again.
    saveRounds(1);
    Response second = browser.get("/api/rounds/mine?before=" + first.get("next").asString());

    assertThat(second.status()).isEqualTo(200);
    assertThat(ids(second.json())).containsExactly(saved.getFirst());
    assertThat(second.json().get("next").isNull()).isTrue();
  }

  /** Rounds saved at the same moment keep a fixed order, so no page repeats or skips one. */
  @Test
  void roundsSavedAtTheSameTimeArePagedWithoutGapsOrRepeats() {
    List<String> saved = saveRounds(RoundService.PAGE_SIZE + 2);
    jdbc.sql("UPDATE rounds SET saved_at = :time WHERE client_round_id::text IN (:ids)")
        .param("time", OffsetDateTime.parse("2026-12-02T12:00:00Z"))
        .param("ids", saved)
        .update();

    JsonNode first = browser.get("/api/rounds/mine").json();
    JsonNode second = browser.get("/api/rounds/mine?before=" + first.get("next").asString()).json();

    List<String> all = new ArrayList<>(ids(first));
    all.addAll(ids(second));
    assertThat(all).isEqualTo(saved.reversed());
    assertThat(second.get("next").isNull()).isTrue();
  }

  @Test
  void listsOneGamesRoundsPagedTheSameWay() {
    List<String> maps = saveRounds(RoundService.PAGE_SIZE + 1);
    String capital = UUID.randomUUID().toString();
    browser.post("/api/rounds", scoredRound(capital, "capital", 1, 1, 60));

    JsonNode capitals = browser.get("/api/rounds/mine?mode=capital").json();
    JsonNode first = browser.get("/api/rounds/mine?mode=map-click").json();
    JsonNode second =
        browser
            .get("/api/rounds/mine?mode=map-click&before=" + first.get("next").asString())
            .json();

    assertThat(ids(capitals)).containsExactly(capital);
    assertThat(capitals.get("next").isNull()).isTrue();
    List<String> all = new ArrayList<>(ids(first));
    all.addAll(ids(second));
    assertThat(all).isEqualTo(maps.reversed());
  }

  @Test
  void anUnknownGameIsA400() {
    Response response = browser.get("/api/rounds/mine?mode=chess");

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").propertyNames()).containsExactly("mode");
  }

  @Test
  void theLastPageHasANullNext() {
    saveRounds(1);
    JsonNode page = browser.get("/api/rounds/mine").json();
    assertThat(page.get("rounds").size()).isEqualTo(1);
    assertThat(page.has("next")).isTrue();
    assertThat(page.get("next").isNull()).isTrue();
  }

  @Test
  void aCursorThatIsNotOneOfTheirRoundsIsA400() {
    BrowserClient other = new BrowserClient(port);
    other.register(uniqueName(), "correct horse");
    String theirs = UUID.randomUUID().toString();
    other.post("/api/rounds", europeRound(theirs));

    for (String before : List.of(theirs, UUID.randomUUID().toString(), "not-a-uuid")) {
      Response response = browser.get("/api/rounds/mine?before=" + before);

      assertThat(response.status()).as(before).isEqualTo(400);
      assertThat(response.raw().headers().firstValue("Content-Type"))
          .hasValue("application/problem+json");
      assertThat(response.json().get("errors").propertyNames())
          .as(before)
          .containsExactly("before");
    }
  }

  /** A round of {@code modeId} with {@code right} of {@code total} answers right. */
  private static Map<String, Object> scoredRound(
      String id, String modeId, int right, int total, long seconds) {
    List<String> countries = List.of("FRA", "DEU", "ITA", "ESP");
    List<String> pairs = new ArrayList<>();
    for (int i = 0; i < total; i++) {
      pairs.add(countries.get(i));
      pairs.add(i < right ? countries.get(i) : "KEN");
    }
    Map<String, Object> body = round(id, List.of(), pairs.toArray(String[]::new));
    body.put("modeId", modeId);
    body.put("method", modeId.equals("map-click") ? "click" : "pick");
    return timed(body, seconds * 1000);
  }

  /**
   * {@code body} with its questions asked one after another, taking {@code ms} in all: the round's
   * time (ADR 0026).
   */
  private static Map<String, Object> timed(Map<String, Object> body, long ms) {
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> answers = (List<Map<String, Object>>) body.get("answers");
    int n = answers.size();
    List<Map<String, Object>> retimed = new ArrayList<>();
    for (int i = 0; i < n; i++) {
      Map<String, Object> answer = new LinkedHashMap<>(answers.get(i));
      answer.put("askedAt", START.plusMillis(ms * i / n).toString());
      answer.put("answeredAt", START.plusMillis(ms * (i + 1) / n).toString());
      retimed.add(answer);
    }
    body.put("answers", retimed);
    body.put("finishedAt", START.plusMillis(ms).toString());
    return body;
  }

  /** Saved with the round, and bests split by it (ADR 0027). */
  @Test
  void theTerritoriesSettingIsSavedAndSplitsTheBests() {
    Map<String, Object> countriesOnly = europeRound(UUID.randomUUID().toString());
    Map<String, Object> withTerritories = europeRound(UUID.randomUUID().toString());
    withTerritories.put("territories", true);

    Response saved = browser.post("/api/rounds", withTerritories);
    assertThat(saved.status()).as(saved.body()).isEqualTo(201);
    assertThat(saved.json().get("territories").asBoolean()).isTrue();
    assertThat(browser.post("/api/rounds", countriesOnly).status()).isEqualTo(201);

    JsonNode bests = browser.get("/api/rounds/mine/bests").json().get("bests");
    assertThat(bests.values())
        .extracting(b -> b.get("territories").asBoolean())
        .containsExactly(false, true);
    assertThat(
            browser
                .get("/api/rounds/mine")
                .json()
                .get("rounds")
                .get(1)
                .get("territories")
                .asBoolean())
        .isTrue();
  }

  @Test
  void aRoundWithoutTerritoriesMayNotAskAboutOne() {
    Map<String, Object> body =
        round(UUID.randomUUID().toString(), List.of(), "GRL", "GRL", "FRA", "FRA");

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("answers[0].targetId").asString())
        .isEqualTo("is a territory, not asked in this round");
  }

  @Test
  void theTerritoriesSettingIsRequired() {
    Map<String, Object> body = europeRound(UUID.randomUUID().toString());
    body.remove("territories");

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").has("territories")).isTrue();
  }

  @Test
  void bestsArePerSettingsByScoreThenTimeInTenthsThenFirstSaved() {
    String best = UUID.randomUUID().toString();
    String capital = UUID.randomUUID().toString();
    String europe = UUID.randomUUID().toString();
    String typed = UUID.randomUUID().toString();
    Map<String, Object> europeBody = scoredRound(europe, "map-click", 1, 2, 30);
    europeBody.put("regions", List.of("Europe"));
    europeBody.put("territories", false);
    Map<String, Object> typedBody = scoredRound(typed, "map-click", 2, 2, 400);
    typedBody.put("method", "type");
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> typedAnswers = (List<Map<String, Object>>) typedBody.get("answers");
    typedBody.put(
        "answers",
        typedAnswers.stream()
            .map(a -> {
              Map<String, Object> withText = new LinkedHashMap<>(a);
              withText.put("typed", a.get("answer"));
              return withText;
            })
            .toList());
    Map<String, Object> almostAsFast =
        scoredRound(UUID.randomUUID().toString(), "map-click", 2, 2, 300);
    // 40 ms faster than the best, but shown as the same time, and saved later.
    timed(almostAsFast, 299_960);
    List<Map<String, Object>> bodies =
        List.of(
            scoredRound(UUID.randomUUID().toString(), "map-click", 3, 4, 100),
            // All right, but fewer questions than the best.
            scoredRound(UUID.randomUUID().toString(), "map-click", 1, 1, 60),
            // All right with more questions, but slower.
            scoredRound(UUID.randomUUID().toString(), "map-click", 2, 2, 600),
            scoredRound(best, "map-click", 2, 2, 300),
            almostAsFast,
            scoredRound(capital, "capital", 0, 1, 50),
            europeBody,
            typedBody);
    for (Map<String, Object> body : bodies) {
      Response saved = browser.post("/api/rounds", body);
      assertThat(saved.status()).as(saved.body()).isEqualTo(201);
    }
    BrowserClient other = new BrowserClient(port);
    other.register(uniqueName(), "correct horse");
    other.post("/api/rounds", scoredRound(UUID.randomUUID().toString(), "flag-name", 1, 1, 10));

    Response response = browser.get("/api/rounds/mine/bests");

    assertThat(response.status()).isEqualTo(200);
    JsonNode bests = response.json().get("bests");
    assertThat(bests.values())
        .extracting(
            b -> b.get("modeId").asString(),
            b -> b.get("method").asString(),
            b -> b.get("regions").size(),
            b -> b.get("played").asInt(),
            b -> b.get("perfect").asInt(),
            b -> b.get("best").get("id").asString())
        .containsExactly(
            tuple("capital", "pick", 0, 1, 0, capital),
            tuple("map-click", "click", 0, 5, 4, best),
            tuple("map-click", "click", 1, 1, 0, europe),
            tuple("map-click", "type", 0, 1, 1, typed));
    assertThat(bests.get(2).get("regions").get(0).asString()).isEqualTo("Europe");
    JsonNode summary = bests.get(1).get("best");
    assertThat(summary.get("score").asInt()).isEqualTo(2);
    assertThat(summary.get("total").asInt()).isEqualTo(2);
    assertThat(summary.get("method").asString()).isEqualTo("click");
    assertThat(summary.has("savedAt")).isTrue();
  }

  /** For the account page: "playing since 12 October · 140 rounds saved" (ADR 0022). */
  @Test
  void theAccountShowsWhenItWasCreatedAndHowManyRoundsItSaved() {
    Instant before = Instant.now().minusSeconds(600);
    assertThat(browser.get("/api/account").json().get("roundsSaved").asInt()).isZero();
    saveRounds(2);
    BrowserClient other = new BrowserClient(port);
    other.register(uniqueName(), "correct horse");
    other.post("/api/rounds", europeRound(UUID.randomUUID().toString()));

    JsonNode account = browser.get("/api/account").json();

    assertThat(account.get("roundsSaved").asInt()).isEqualTo(2);
    assertThat(Instant.parse(account.get("createdAt").asString())).isBetween(before, Instant.now());
  }

  @Test
  void aPlayerWithoutRoundsHasNoBests() {
    Response response = browser.get("/api/rounds/mine/bests");

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.json().get("bests").size()).isZero();
  }

  @Test
  void invalidRoundsListTheFields() {
    Map<String, Object> body =
        round(UUID.randomUUID().toString(), List.of("Europe"), "FRA", "FRA", "KEN", "XXX");
    body.put("modeId", "no-such-mode");

    Response response = browser.post("/api/rounds", body);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.raw().headers().firstValue("Content-Type"))
        .hasValue("application/problem+json");
    assertThat(response.json().get("errors").propertyNames())
        .containsExactlyInAnyOrder("modeId", "answers[1].targetId", "answers[1].answer");
    assertThat(browser.get("/api/rounds/mine").json().get("rounds").size()).isZero();
  }

  @Test
  void malformedRoundsAreRefusedByBeanValidation() {
    Map<String, Object> noAnswers = round(UUID.randomUUID().toString(), List.of());
    Map<String, Object> noId = europeRound(UUID.randomUUID().toString());
    noId.remove("id");
    Map<String, Object> noMethod = europeRound(UUID.randomUUID().toString());
    noMethod.remove("method");

    assertThat(browser.post("/api/rounds", noAnswers).json().get("errors").propertyNames())
        .containsExactly("answers");
    assertThat(browser.post("/api/rounds", noId).json().get("errors").propertyNames())
        .containsExactly("id");
    assertThat(browser.post("/api/rounds", noMethod).json().get("errors").propertyNames())
        .containsExactly("method");
  }

  @Test
  void badJsonValuesAreA400() {
    Map<String, Object> body = europeRound("not-a-uuid");
    assertThat(browser.post("/api/rounds", body).status()).isEqualTo(400);
  }

  @Test
  void loggedOutPlayersGetA401() {
    BrowserClient anonymous = new BrowserClient(port);
    anonymous.get("/api/session");

    assertThat(anonymous.post("/api/rounds", europeRound(UUID.randomUUID().toString())).status())
        .isEqualTo(401);
    Response list = anonymous.get("/api/rounds/mine");
    assertThat(list.status()).isEqualTo(401);
    assertThat(list.json().get("detail").asString()).isEqualTo("Log in first.");
    assertThat(anonymous.get("/api/rounds/mine/bests").status()).isEqualTo(401);
  }

  @Test
  void savingNeedsTheCsrfToken() {
    Response response =
        browser.postWithoutCsrfToken("/api/rounds", europeRound(UUID.randomUUID().toString()));

    assertThat(response.status()).isEqualTo(403);
    assertThat(browser.get("/api/rounds/mine").json().get("rounds").size()).isZero();
  }

  /** The 201 shows the times as stored (Postgres keeps microseconds), like every later read. */
  /** ADR 0026: the time an answer shows, until the next question, doesn't count. */
  @Test
  void aRoundsTimeIsHowLongItsQuestionsWereAsked() {
    String id = UUID.randomUUID().toString();
    Map<String, Object> body = round(id, List.of(), "FRA", "FRA", "DEU", "DEU");
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> answers = (List<Map<String, Object>>) body.get("answers");
    // Asked at 0 s, answered at 10 s; asked at 25 s, answered at 30 s. The round took 600 s.
    Map<String, Object> second = new LinkedHashMap<>(answers.get(1));
    second.put("askedAt", START.plusSeconds(25).toString());
    body.put("answers", List.of(answers.get(0), second));

    JsonNode created = browser.post("/api/rounds", body).json();
    assertThat(created.get("durationMs").asLong()).isEqualTo(15_000L);
    JsonNode listed = browser.get("/api/rounds/mine").json().get("rounds").get(0);
    assertThat(listed.get("durationMs").asLong()).isEqualTo(15_000L);
  }

  @Test
  void theSavedTimesMatchWhatLaterReadsReturn() {
    String id = UUID.randomUUID().toString();
    Map<String, Object> body = round(id, List.of(), "FRA", "FRA");
    body.put("startedAt", "2026-12-01T09:59:59.123456789Z");

    JsonNode created = browser.post("/api/rounds", body).json();
    JsonNode listed = browser.get("/api/rounds/mine").json().get("rounds").get(0);

    assertThat(created.get("startedAt").asString()).isEqualTo("2026-12-01T09:59:59.123456Z");
    for (String field : List.of("startedAt", "finishedAt", "savedAt")) {
      assertThat(listed.get(field).asString()).as(field).isEqualTo(created.get(field).asString());
    }
  }
}
