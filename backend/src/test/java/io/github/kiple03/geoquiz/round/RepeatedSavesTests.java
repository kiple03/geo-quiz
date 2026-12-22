package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/**
 * The same round or game sent many times at once, e.g. by a phone with a bad connection: each
 * request must make do with one database connection at a time, or a few of them wait for each other
 * until they time out. The small pool and short timeout show that quickly.
 */
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = {
      "spring.datasource.hikari.maximum-pool-size=3",
      "spring.datasource.hikari.connection-timeout=2000"
    })
@Import(TestcontainersConfiguration.class)
class RepeatedSavesTests {

  private static final int AT_ONCE = 40;
  private static final int REPEATS = 400;

  @LocalServerPort private int port;

  private BrowserClient player() {
    BrowserClient browser = new BrowserClient(port);
    browser.register(
        "s" + UUID.randomUUID().toString().replace("-", "").substring(0, 12), "correct horse");
    return browser;
  }

  /** Sends the body once, then again many times at once; returns the statuses of the repeats. */
  private static List<Integer> repeat(BrowserClient player, String path, Object body)
      throws Exception {
    assertThat(player.post(path, body).status()).isEqualTo(201);
    Callable<Integer> again = () -> player.post(path, body).status();
    List<Integer> statuses = new ArrayList<>();
    try (var threads = Executors.newFixedThreadPool(AT_ONCE)) {
      for (Future<Integer> status : threads.invokeAll(Collections.nCopies(REPEATS, again))) {
        statuses.add(status.get());
      }
    }
    return statuses;
  }

  @Test
  void aRoundSentManyTimesAtOnceIsAnsweredEveryTime() throws Exception {
    Instant start = Instant.parse("2026-12-01T10:00:00Z");
    List<Map<String, Object>> answers = new ArrayList<>();
    for (String id : List.of("FRA", "DEU", "ITA", "ESP", "PRT", "NLD", "BEL", "AUT", "CHE")) {
      Instant asked = start.plusSeconds(2L * answers.size());
      answers.add(
          Map.of(
              "targetId",
              id,
              "answer",
              id,
              "askedAt",
              asked.toString(),
              "answeredAt",
              asked.plusSeconds(2).toString()));
    }
    Map<String, Object> round =
        Map.of(
            "id",
            UUID.randomUUID().toString(),
            "modeId",
            "map-click",
            "method",
            "click",
            "regions",
            List.of("Europe"),
            "territories",
            false,
            "startedAt",
            start.toString(),
            "finishedAt",
            start.plusSeconds(60).toString(),
            "answers",
            answers);

    assertThat(repeat(player(), "/api/rounds", round)).hasSize(REPEATS).containsOnly(200);
  }

  @Test
  void aGameOfFillTheMapSentManyTimesAtOnceIsAnsweredEveryTime() throws Exception {
    Instant start = Instant.parse("2026-12-01T10:00:00Z");
    Map<String, Object> game =
        Map.of(
            "id", UUID.randomUUID().toString(),
            "hard", false,
            "startedAt", start.toString(),
            "finishedAt", start.plusSeconds(60).toString(),
            "durationMs", 60_000,
            "found", List.of(Map.of("id", "FRA", "atMs", 0)));

    assertThat(repeat(player(), "/api/fill-results", game)).hasSize(REPEATS).containsOnly(200);
  }
}
