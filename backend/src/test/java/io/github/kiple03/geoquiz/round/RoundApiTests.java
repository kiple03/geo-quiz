package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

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
import tools.jackson.databind.JsonNode;

/**
 * Saving and listing rounds over HTTP (ADR 0012). Same context as AuthApiTests, so it shares its
 * database container.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class RoundApiTests {

  private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

  @LocalServerPort private int port;
  @Autowired private RoundRepository rounds;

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
              "targetId", pairs[i],
              "answer", pairs[i + 1],
              "answeredAt", START.plusSeconds(10L * (i + 1)).toString()));
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", id);
    body.put("modeId", "map-click");
    body.put("regions", regions);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(600).toString());
    body.put("answers", answers);
    return body;
  }

  private static Map<String, Object> europeRound(String id) {
    return round(id, List.of("Europe"), "FRA", "FRA", "DEU", "AUT", "ITA", "ITA");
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

    assertThat(browser.post("/api/rounds", noAnswers).json().get("errors").propertyNames())
        .containsExactly("answers");
    assertThat(browser.post("/api/rounds", noId).json().get("errors").propertyNames())
        .containsExactly("id");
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
  }

  @Test
  void savingNeedsTheCsrfToken() {
    Response response =
        browser.postWithoutCsrfToken("/api/rounds", europeRound(UUID.randomUUID().toString()));

    assertThat(response.status()).isEqualTo(403);
    assertThat(browser.get("/api/rounds/mine").json().get("rounds").size()).isZero();
  }

  /** The 201 shows the times as stored (Postgres keeps microseconds), like every later read. */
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
