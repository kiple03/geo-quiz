package io.github.kiple03.geoquiz.progress;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import tools.jackson.databind.JsonNode;

/** A player's globe over HTTP (ADR 0057). Same context as RoundApiTests. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class ProgressApiTests {

  private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

  @LocalServerPort private int port;

  private BrowserClient player;

  @BeforeEach
  void loggedIn() {
    player = newPlayer();
  }

  private BrowserClient newPlayer() {
    BrowserClient browser = new BrowserClient(port);
    browser.register(
        "p" + UUID.randomUUID().toString().replace("-", "").substring(0, 12), "correct horse");
    return browser;
  }

  /** A round of the world: each country asked, right, or wrong when written "-FRA". */
  private static Map<String, Object> round(String mode, String... asked) {
    List<Map<String, Object>> answers = new ArrayList<>();
    for (String entry : asked) {
      boolean wrong = entry.startsWith("-");
      String target = wrong ? entry.substring(1) : entry;
      Instant at = START.plusSeconds(answers.size());
      answers.add(
          Map.of(
              "targetId",
              target,
              // Any other country.
              "answer",
              wrong ? "BRA" : target,
              "askedAt",
              at.toString(),
              "answeredAt",
              at.plusSeconds(1).toString()));
    }
    Map<String, Object> body = new HashMap<>();
    body.put("id", UUID.randomUUID().toString());
    body.put("modeId", mode);
    body.put("method", mode.equals("map-click") ? "click" : "pick");
    body.put("regions", List.of());
    body.put("territories", false);
    body.put("startedAt", START.toString());
    body.put("finishedAt", START.plusSeconds(600).toString());
    body.put("answers", answers);
    return body;
  }

  private static List<String> ids(JsonNode list) {
    List<String> ids = new ArrayList<>();
    list.forEach(id -> ids.add(id.asString()));
    return ids;
  }

  private JsonNode save(Map<String, Object> round) {
    Response response = player.post("/api/rounds", round);
    assertThat(response.status()).isIn(200, 201);
    return response.json().get("globe");
  }

  private JsonNode globe(String game) {
    Response response = player.get("/api/progress/mine");
    assertThat(response.status()).isEqualTo(200);
    return response.json().get(game);
  }

  @Test
  void aCountryIsSpottedThenDiscoveredAndAMissNeverTakesItBack() {
    JsonNode first = save(round("map-click", "FRA", "DEU", "-ITA"));
    assertThat(ids(first.get("spotted"))).containsExactly("FRA", "DEU");
    assertThat(ids(first.get("discovered"))).isEmpty();

    JsonNode second = save(round("map-click", "ITA", "FRA", "-DEU"));
    assertThat(ids(second.get("discovered"))).containsExactly("FRA");
    assertThat(ids(second.get("spotted"))).containsExactly("ITA");

    JsonNode countries = globe("countries");
    assertThat(ids(countries.get("discovered"))).containsExactly("FRA");
    // Germany was missed, and stays spotted.
    assertThat(ids(countries.get("spotted"))).containsExactly("DEU", "ITA");

    // Discovered already: nothing new.
    JsonNode third = save(round("map-click", "FRA"));
    assertThat(ids(third.get("discovered"))).isEmpty();
    // However often it is missed, it stays discovered.
    save(round("map-click", "-FRA"));
    save(round("map-click", "-FRA"));
    assertThat(ids(globe("countries").get("discovered"))).containsExactly("FRA");
    // The misses in between don't count: right for the second time.
    assertThat(ids(save(round("map-click", "DEU")).get("discovered"))).containsExactly("DEU");
  }

  @Test
  void bothCapitalGamesFillOneGlobeAndTheOthersStayAsTheyWere() {
    save(round("capital", "FRA"));
    assertThat(ids(save(round("capital-country", "FRA")).get("discovered"))).containsExactly("FRA");
    save(round("flag-pick", "FRA"));

    assertThat(ids(globe("capitals").get("discovered"))).containsExactly("FRA");
    assertThat(ids(globe("flags").get("spotted"))).containsExactly("FRA");
    assertThat(ids(globe("countries").get("spotted"))).isEmpty();
  }

  @Test
  void anOutlineRoundIsSavedAndChangesNoGlobe() {
    assertThat(save(round("outline-name", "FRA")).isNull()).isTrue();
    assertThat(save(round("outline-pick", "FRA")).isNull()).isTrue();

    for (String game : List.of("countries", "capitals", "flags")) {
      assertThat(ids(globe(game).get("spotted"))).as(game).isEmpty();
    }
  }

  @Test
  void aRoundSentAgainCountsOnceAndTellsTheSameChanges() {
    Map<String, Object> first = round("map-click", "FRA");
    save(first);
    save(round("map-click", "FRA"));

    // What it changed when it was saved, whatever came after.
    assertThat(ids(save(first).get("spotted"))).containsExactly("FRA");
    assertThat(ids(globe("countries").get("discovered"))).containsExactly("FRA");
  }

  @Test
  void territoriesAreOnNoGlobeButTheCountriesAskedWithThemAre() {
    Map<String, Object> round = round("map-click", "GRL", "FRA");
    round.put("territories", true);

    assertThat(ids(save(round).get("spotted"))).containsExactly("FRA");
    assertThat(ids(globe("countries").get("spotted"))).containsExactly("FRA");
  }

  @Test
  void aGlobeIsThePlayersOwnAndNeedsALogin() {
    save(round("map-click", "FRA"));
    player = newPlayer();
    assertThat(ids(globe("countries").get("spotted"))).isEmpty();
    assertThat(new BrowserClient(port).get("/api/progress/mine").status()).isEqualTo(401);
  }
}
