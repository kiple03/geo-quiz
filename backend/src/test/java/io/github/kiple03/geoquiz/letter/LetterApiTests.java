package io.github.kiple03.geoquiz.letter;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import java.util.ArrayList;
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

/** The player's collection in A to Z over HTTP (ADR 0077). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class LetterApiTests {

  private static final String MINE = "/api/letters/mine";

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private LetterData data;
  @Autowired private DailyCounts counts;

  private BrowserClient browser;

  @BeforeEach
  void loggedIn() {
    browser = new BrowserClient(port);
    browser.register(
        "z" + UUID.randomUUID().toString().replace("-", "").substring(0, 12), "correct horse");
  }

  private Response add(Map<String, Integer> found) {
    return browser.post(MINE, Map.of("found", found));
  }

  /** The collection, as "S 7" or "Z 2 collected". */
  private static List<String> lettersIn(Response response) {
    assertThat(response.status()).isEqualTo(200);
    List<String> letters = new ArrayList<>();
    response
        .json()
        .get("letters")
        .forEach(l ->
            letters.add(
                l.get("letter").asString()
                    + " "
                    + l.get("found").asInt()
                    + (l.get("collected").asBoolean() ? " collected" : "")));
    return letters;
  }

  @Test
  void hasTheLettersOfTheCountries() {
    assertThat(data.totals()).hasSize(24).doesNotContainKeys("W", "X");
    assertThat(data.totals()).containsEntry("S", 26).containsEntry("O", 1).containsEntry("Z", 2);
    assertThat(data.totals().values().stream().mapToInt(n -> n).sum()).isEqualTo(197);
  }

  @Test
  void keepsTheBetterOfEachLetter() {
    assertThat(lettersIn(browser.get(MINE))).isEmpty();
    assertThat(lettersIn(add(Map.of("S", 7, "Z", 2)))).containsExactly("S 7", "Z 2 collected");
    assertThat(lettersIn(add(Map.of("S", 5, "Z", 1, "A", 3))))
        .containsExactly("A 3", "S 7", "Z 2 collected");
    assertThat(lettersIn(add(Map.of("S", 26)))).contains("S 26 collected");
    assertThat(lettersIn(browser.get(MINE)))
        .containsExactly("A 3", "S 26 collected", "Z 2 collected");
  }

  @Test
  void aCollectedLetterStaysWhenItGetsMoreCountries() {
    add(Map.of("Z", 2));
    jdbc.sql("UPDATE letter_results SET found = 1 WHERE letter = 'Z'").update();
    assertThat(lettersIn(browser.get(MINE))).containsExactly("Z 1 collected");
    assertThat(lettersIn(add(Map.of("Z", 1)))).containsExactly("Z 1 collected");
  }

  @Test
  void refusesWhatCannotBe() {
    assertThat(add(Map.of("W", 1)).status()).isEqualTo(400);
    assertThat(add(Map.of("Z", 3)).status()).isEqualTo(400);
    assertThat(add(Map.of("A", 1, "Z", 0)).status()).isEqualTo(400);
    assertThat(add(Map.of()).status()).isEqualTo(400);
    // Nothing of a refused request is kept.
    assertThat(lettersIn(browser.get(MINE))).isEmpty();
  }

  @Test
  void isTheirsAlone() {
    add(Map.of("S", 7));
    BrowserClient other = new BrowserClient(port);
    assertThat(other.get(MINE).status()).isEqualTo(401);
    other.register("y" + UUID.randomUUID().toString().substring(0, 8), "correct horse");
    assertThat(lettersIn(other.get(MINE))).isEmpty();
  }

  @Test
  void countsGamesLoggedInAndOut() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
    BrowserClient visitor = new BrowserClient(port);
    visitor.get("/api/session");
    assertThat(visitor.post("/api/letters/games", Map.of()).status()).isEqualTo(204);
    assertThat(browser.post("/api/letters/games", Map.of()).status()).isEqualTo(204);
    counts.save();
    assertThat(
            jdbc.sql("SELECT what FROM daily_counts WHERE what LIKE '%a-to-z' ORDER BY what")
                .query(String.class)
                .list())
        .containsExactly("logged-in:a-to-z", "logged-out:a-to-z");
  }
}
