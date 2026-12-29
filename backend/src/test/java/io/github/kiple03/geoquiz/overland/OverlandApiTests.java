package io.github.kiple03.geoquiz.overland;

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

/** The player's bests in Overland over HTTP (ADR 0080). Portugal to Germany is Spain, France. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class OverlandApiTests {

  private static final String MINE = "/api/overland/mine";

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private DailyCounts counts;

  private BrowserClient browser;

  @BeforeEach
  void loggedIn() {
    browser = new BrowserClient(port);
    browser.register(
        "o" + UUID.randomUUID().toString().replace("-", "").substring(0, 12), "correct horse");
  }

  private Response save(String length, String from, String to, long ms, String... named) {
    return save(length, from, to, ms, 0, named);
  }

  private Response save(
      String length, String from, String to, long ms, int shown, String... named) {
    return browser.post(
        MINE,
        Map.of(
            "length",
            length,
            "from",
            from,
            "to",
            to,
            "named",
            List.of(named),
            "shown",
            shown,
            "durationMs",
            ms));
  }

  private Response toGermany(long ms, String... named) {
    return save("short", "PRT", "DEU", ms, named);
  }

  /** The bests, as "short 1 extra in 5000". */
  private static List<String> bestsIn(Response response) {
    assertThat(response.status()).isEqualTo(200);
    List<String> bests = new ArrayList<>();
    response
        .json()
        .get("bests")
        .forEach(b ->
            bests.add(
                b.get("length").asString()
                    + " "
                    + b.get("extra").asInt()
                    + " extra in "
                    + b.get("durationMs").asLong()));
    return bests;
  }

  @Test
  void keepsTheBestPerLength() {
    assertThat(bestsIn(browser.get(MINE))).isEmpty();
    // Egypt doesn't border the route, and Andorra is a detour: both count.
    assertThat(bestsIn(toGermany(5000, "ESP", "EGY", "AND", "FRA")))
        .containsExactly("short 2 extra in 5000");
    // Fewer countries win over less time, then less time wins.
    assertThat(bestsIn(toGermany(4000, "ESP", "EGY", "AND", "EGY", "FRA")))
        .containsExactly("short 2 extra in 5000");
    assertThat(bestsIn(toGermany(9000, "ESP", "FRA"))).containsExactly("short 0 extra in 9000");
    assertThat(bestsIn(toGermany(9500, "ESP", "FRA"))).containsExactly("short 0 extra in 9000");
    assertThat(bestsIn(toGermany(8000, "ESP", "FRA"))).containsExactly("short 0 extra in 8000");
    assertThat(bestsIn(save("medium", "PRT", "BLR", 7000, "ESP", "FRA", "DEU", "POL")))
        .containsExactly("medium 0 extra in 7000", "short 0 extra in 8000");
  }

  @Test
  void growsFromTheStartOnly() {
    // France borders Germany, the destination, but nothing reached from Portugal yet.
    assertThat(toGermany(5000, "FRA", "ESP").status()).isEqualTo(400);
    assertThat(bestsIn(toGermany(5000, "FRA", "ESP", "FRA")))
        .containsExactly("short 1 extra in 5000");
  }

  @Test
  void countsOneExtraForEachCountryShown() {
    assertThat(bestsIn(save("short", "PRT", "DEU", 5000, 2, "ESP", "EGY", "FRA")))
        .containsExactly("short 3 extra in 5000");
    assertThat(bestsIn(save("short", "PRT", "DEU", 5000, 1, "ESP", "FRA")))
        .containsExactly("short 1 extra in 5000");
    // Egypt isn't on the route, so it can't have been shown.
    assertThat(save("short", "PRT", "DEU", 5000, 3, "ESP", "EGY", "FRA").status()).isEqualTo(400);
    assertThat(save("short", "PRT", "DEU", 5000, -1, "ESP", "FRA").status()).isEqualTo(400);
  }

  @Test
  void refusesWhatCannotBe() {
    // Another length, no way by land, and no countries.
    assertThat(save("huge", "PRT", "DEU", 5000, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(save("long", "PRT", "DEU", 5000, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(save("short", "PRT", "JPN", 5000, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(save("short", "PRT", "BRA", 5000, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(save("short", "PRT", "XXX", 5000, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(save("short", "PRT", "PRT", 5000, "ESP").status()).isEqualTo(400);
    // Greenland is a territory.
    assertThat(toGermany(5000, "GRL", "ESP", "FRA").status()).isEqualTo(400);
    // Not there yet, there already, and named twice.
    assertThat(toGermany(5000, "ESP").status()).isEqualTo(400);
    assertThat(toGermany(5000).status()).isEqualTo(400);
    assertThat(toGermany(5000, "ESP", "FRA", "ITA").status()).isEqualTo(400);
    assertThat(toGermany(5000, "ESP", "ESP", "FRA").status()).isEqualTo(400);
    assertThat(toGermany(5000, "DEU", "ESP", "FRA").status()).isEqualTo(400);
    assertThat(toGermany(0, "ESP", "FRA").status()).isEqualTo(400);
    assertThat(bestsIn(browser.get(MINE))).isEmpty();
  }

  @Test
  void spainAndMoroccoAreNoNeighbours() {
    // By Ceuta, France to Mauritania would be three countries.
    assertThat(save("short", "FRA", "MRT", 5000, "ESP", "MAR", "DZA").status()).isEqualTo(400);
  }

  @Test
  void areTheirsAlone() {
    toGermany(5000, "ESP", "FRA");
    BrowserClient other = new BrowserClient(port);
    assertThat(other.get(MINE).status()).isEqualTo(401);
    other.register("p" + UUID.randomUUID().toString().substring(0, 8), "correct horse");
    assertThat(bestsIn(other.get(MINE))).isEmpty();
  }

  @Test
  void countsGamesLoggedInAndOut() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
    BrowserClient visitor = new BrowserClient(port);
    visitor.get("/api/session");
    assertThat(visitor.post("/api/overland/games", Map.of()).status()).isEqualTo(204);
    assertThat(browser.post("/api/overland/games", Map.of()).status()).isEqualTo(204);
    counts.save();
    assertThat(
            jdbc.sql("SELECT what FROM daily_counts WHERE what LIKE '%overland' ORDER BY what")
                .query(String.class)
                .list())
        .containsExactly("logged-in:overland", "logged-out:overland");
  }
}
