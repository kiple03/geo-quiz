package io.github.kiple03.geoquiz.security;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** The limit on every API request by address (ADR 0053), with a small capacity. */
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = {
      "geoquiz.rate-limits.requests.capacity=3",
      "geoquiz.rate-limits.voyage-pictures.capacity=5"
    })
@Import(TestcontainersConfiguration.class)
class RequestLimitFilterTests {

  @LocalServerPort private int port;

  @Test
  void everyRequestCountsButHealthChecks() {
    BrowserClient browser = new BrowserClient(port);
    // The voyage's pictures have a limit of their own (ADR 0068): a journal has many.
    String picture = "/api/voyage/pictures/none.webp";
    for (int i = 0; i < 5; i++) assertThat(browser.get(picture).status()).isEqualTo(404);
    assertThat(browser.get(picture).status()).isEqualTo(429);

    assertThat(browser.get("/api/session").status()).isEqualTo(200);
    assertThat(browser.get("/api/account").status()).isEqualTo(401);
    assertThat(browser.get("/api/leaderboards").status()).isEqualTo(200);

    Response refused = browser.get("/api/session");
    assertThat(refused.status()).isEqualTo(429);
    assertThat(refused.raw().headers().firstValue("Content-Type").orElseThrow())
        .startsWith("application/problem+json");
    assertThat(refused.raw().headers().firstValue("Cache-Control")).hasValue("no-store");
    assertThat(Long.parseLong(refused.raw().headers().firstValue("Retry-After").orElseThrow()))
        .isPositive();
    assertThat(refused.json().get("detail").asString()).startsWith("Too many requests. Wait ");

    for (int i = 0; i < 5; i++) {
      assertThat(browser.get("/api/health").status()).isEqualTo(200);
      assertThat(browser.get("/api/health/readiness").status()).isEqualTo(200);
    }
  }
}
