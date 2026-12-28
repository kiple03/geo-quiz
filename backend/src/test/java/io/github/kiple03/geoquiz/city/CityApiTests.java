package io.github.kiple03.geoquiz.city;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import java.util.ArrayList;
import java.util.HashMap;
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

/** The player's bests in Find the city over HTTP (ADR 0078). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class CityApiTests {

  private static final String MINE = "/api/cities/mine";

  private static final List<String> EUROPE =
      List.of(
          "London",
          "Paris",
          "Berlin",
          "Madrid",
          "Rome",
          "Oslo",
          "Stockholm",
          "Athens",
          "Vienna",
          "Dublin");

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private CityData data;
  @Autowired private DailyCounts counts;

  private BrowserClient browser;

  @BeforeEach
  void loggedIn() {
    browser = new BrowserClient(port);
    browser.register(
        "c" + UUID.randomUUID().toString().replace("-", "").substring(0, 12), "correct horse");
  }

  /** A guess this many degrees north of the city: 111.2 km each. */
  private Map<String, Object> guess(String name, double degrees) {
    CityData.City city = data.find(name).orElseThrow();
    return Map.of("lon", city.lon(), "lat", city.lat() + degrees);
  }

  private Map<String, Object> asked(String name, double... degrees) {
    List<Object> guesses = new ArrayList<>();
    for (double d : degrees) guesses.add(guess(name, d));
    return Map.of("name", name, "guesses", guesses);
  }

  /** Ten cities, each found at once this far off, but for the first ones given. */
  @SafeVarargs
  private List<Map<String, Object>> cities(double degrees, Map<String, Object>... first) {
    List<Map<String, Object>> all = new ArrayList<>(List.of(first));
    for (String name : EUROPE.subList(all.size(), EUROPE.size())) all.add(asked(name, degrees));
    return all;
  }

  private Response save(String region, String level, List<?> cities) {
    Map<String, Object> body = new HashMap<>();
    body.put("region", region);
    body.put("level", level);
    body.put("cities", cities);
    return browser.post(MINE, body);
  }

  /** The bests, as "Europe easy 10 in 1112". */
  private static List<String> bestsIn(Response response) {
    assertThat(response.status()).isEqualTo(200);
    List<String> bests = new ArrayList<>();
    response
        .json()
        .get("bests")
        .forEach(b ->
            bests.add(
                (b.get("region").isNull() ? "-" : b.get("region").asString())
                    + " "
                    + b.get("level").asString()
                    + " "
                    + b.get("found").asInt()
                    + " in "
                    + b.get("km").asInt()));
    return bests;
  }

  @Test
  void keepsTheBestPerRegionAndLevel() {
    assertThat(bestsIn(browser.get(MINE))).isEmpty();
    assertThat(bestsIn(save("Europe", "easy", cities(1))))
        .containsExactly("Europe easy 10 in 1112");
    // Fewer km is better, more is not.
    assertThat(bestsIn(save("Europe", "easy", cities(2))))
        .containsExactly("Europe easy 10 in 1112");
    assertThat(bestsIn(save("Europe", "easy", cities(0.5))))
        .containsExactly("Europe easy 10 in 556");
    assertThat(bestsIn(save(null, "extreme", cities(0.5))))
        .containsExactly("Europe easy 10 in 556", "- extreme 10 in 556");
  }

  @Test
  void countsTheKmOfEveryGuess() {
    // London at the second try, Paris not at all: more found wins over fewer km.
    var round = cities(0.1, asked("London", 5, 0.1), asked("Paris", 5, 4, 3));
    assertThat(bestsIn(save("Europe", "hard", round))).containsExactly("Europe hard 9 in 1990");
    assertThat(bestsIn(save("Europe", "hard", cities(1.7))))
        .containsExactly("Europe hard 10 in 1890");
    assertThat(bestsIn(save("Europe", "hard", cities(0, asked("London", 2, 2, 2)))))
        .containsExactly("Europe hard 10 in 1890");
  }

  @Test
  void measuresTheShortWayRound() {
    Map<String, Object> suva = new HashMap<>(guess("Suva", 0));
    suva.put("lon", (double) suva.get("lon") - 360);
    var round = cities(0, Map.of("name", "Suva", "guesses", List.of(suva)));
    assertThat(bestsIn(save(null, "easy", round))).containsExactly("- easy 10 in 0");
  }

  @Test
  void refusesWhatCannotBe() {
    assertThat(save("Atlantis", "easy", cities(0)).status()).isEqualTo(400);
    assertThat(save("Europe", "custom", cities(0)).status()).isEqualTo(400);
    assertThat(save("Asia", "easy", cities(0)).status()).isEqualTo(400);
    assertThat(save("Europe", "easy", cities(0).subList(0, 9)).status()).isEqualTo(400);
    assertThat(save("Europe", "easy", cities(0, asked("Paris", 0))).status()).isEqualTo(400);
    assertThat(save("Europe", "easy", cities(0, asked("London", 5, 5))).status()).isEqualTo(400);
    assertThat(save("Europe", "easy", cities(0, asked("London", 0, 0))).status()).isEqualTo(400);
    assertThat(save("Europe", "easy", cities(0, asked("London", 80))).status()).isEqualTo(400);
    var unknown = Map.<String, Object>of("name", "Atlantis", "guesses", List.of(guess("Oslo", 0)));
    assertThat(save("Europe", "easy", cities(0, unknown)).status()).isEqualTo(400);
    assertThat(bestsIn(browser.get(MINE))).isEmpty();
  }

  @Test
  void areTheirsAlone() {
    save("Europe", "easy", cities(1));
    BrowserClient other = new BrowserClient(port);
    assertThat(other.get(MINE).status()).isEqualTo(401);
    other.register("d" + UUID.randomUUID().toString().substring(0, 8), "correct horse");
    assertThat(bestsIn(other.get(MINE))).isEmpty();
  }

  @Test
  void countsGamesLoggedInAndOut() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
    BrowserClient visitor = new BrowserClient(port);
    visitor.get("/api/session");
    assertThat(visitor.post("/api/cities/games", Map.of()).status()).isEqualTo(204);
    assertThat(browser.post("/api/cities/games", Map.of()).status()).isEqualTo(204);
    counts.save();
    assertThat(
            jdbc.sql("SELECT what FROM daily_counts WHERE what LIKE '%find-the-city' ORDER BY what")
                .query(String.class)
                .list())
        .containsExactly("logged-in:find-the-city", "logged-out:find-the-city");
  }
}
