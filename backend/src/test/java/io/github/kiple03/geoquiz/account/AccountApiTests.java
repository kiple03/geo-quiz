package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Credentials;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Deleting an account, and the end of its sessions, over HTTP (ADR 0016). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AccountApiTests {

  private static final String PASSWORD = "correct horse";

  @LocalServerPort private int port;
  @Autowired private UserRepository users;
  @Autowired private JdbcClient jdbc;

  private static String uniqueName() {
    return "d" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  private BrowserClient registered(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    return browser;
  }

  private BrowserClient loggedIn(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    Response login = browser.post("/api/auth/login", new Credentials(name, PASSWORD));
    assertThat(login.status()).isEqualTo(200);
    return browser;
  }

  private static Response delete(BrowserClient browser, String password) {
    return browser.post("/api/account/delete", Map.of("password", password));
  }

  private static void saveRound(BrowserClient browser) {
    Instant start = Instant.parse("2026-12-01T10:00:00Z");
    Map<String, Object> round =
        Map.of(
            "id", UUID.randomUUID().toString(),
            "modeId", "map-click",
            "method", "click",
            "regions", List.of(),
            "territories", false,
            "startedAt", start.toString(),
            "finishedAt", start.plusSeconds(60).toString(),
            "answers",
                List.of(
                    Map.of(
                        "targetId",
                        "FRA",
                        "answer",
                        "FRA",
                        "askedAt",
                        start.toString(),
                        "answeredAt",
                        start.plusSeconds(10).toString())));
    assertThat(browser.post("/api/rounds", round).status()).isEqualTo(201);
  }

  private static boolean isLoggedOut(BrowserClient browser) {
    return browser.get("/api/session").json().get("user").isNull();
  }

  private int roundsOf(long userId) {
    return jdbc.sql("SELECT count(*) FROM rounds WHERE user_id = :id")
        .param("id", userId)
        .query(Integer.class)
        .single();
  }

  @Test
  void deletingRemovesTheAccountAndItsRoundsAndEndsTheSession() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    saveRound(browser);
    long id = users.findByUsernameIgnoreCase(name).orElseThrow().id();

    Response response = delete(browser, PASSWORD);

    assertThat(response.status()).isEqualTo(204);
    // Both cookies are emptied and expire at once.
    assertThat(response.setCookie("JSESSIONID").orElseThrow()).startsWith("JSESSIONID=;");
    assertThat(response.setCookie("XSRF-TOKEN").orElseThrow()).startsWith("XSRF-TOKEN=;");
    assertThat(users.findById(id)).isEmpty();
    assertThat(roundsOf(id)).isZero();
    assertThat(isLoggedOut(browser)).isTrue();
    BrowserClient again = new BrowserClient(port);
    again.get("/api/session");
    assertThat(again.post("/api/auth/login", new Credentials(name, PASSWORD)).status())
        .isEqualTo(401);
  }

  @Test
  void aWrongPasswordDeletesNothing() {
    String name = uniqueName();
    BrowserClient browser = registered(name);

    Response response = delete(browser, "wrong password");

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().at("/errors/password").asString()).isEqualTo("is wrong");
    assertThat(users.findByUsernameIgnoreCase(name)).isPresent();
    assertThat(isLoggedOut(browser)).isFalse();
  }

  @Test
  void aMissingPasswordIsAFieldError() {
    BrowserClient browser = registered(uniqueName());

    Response response = browser.post("/api/account/delete", Map.of());

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().at("/errors/password").asString()).isEqualTo("is required");
  }

  @Test
  void deletingNeedsALogin() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");

    assertThat(delete(browser, PASSWORD).status()).isEqualTo(401);
  }

  @Test
  void deletingNeedsTheCsrfToken() {
    String name = uniqueName();
    BrowserClient browser = registered(name);

    Response response =
        browser.postWithoutCsrfToken("/api/account/delete", Map.of("password", PASSWORD));

    assertThat(response.status()).isEqualTo(403);
    assertThat(users.findByUsernameIgnoreCase(name)).isPresent();
  }

  @Test
  void theAccountsOtherSessionsEndOnTheirNextRequest() {
    String name = uniqueName();
    BrowserClient deleting = registered(name);
    BrowserClient other = loggedIn(name);

    assertThat(delete(deleting, PASSWORD).status()).isEqualTo(204);

    assertThat(other.get("/api/rounds/mine").status()).isEqualTo(401);
    assertThat(isLoggedOut(other)).isTrue();
  }

  @Test
  void aNameTakenAgainIsNotReachedFromTheDeletedAccountsSessions() {
    String name = uniqueName();
    BrowserClient deleting = registered(name);
    BrowserClient old = loggedIn(name);
    assertThat(delete(deleting, PASSWORD).status()).isEqualTo(204);
    BrowserClient newOwner = registered(name);
    saveRound(newOwner);

    assertThat(old.get("/api/rounds/mine").status()).isEqualTo(401);
    assertThat(isLoggedOut(old)).isTrue();
    assertThat(newOwner.get("/api/rounds/mine").json().get("rounds")).hasSize(1);
  }

  @Test
  void anAccountDeletedByHandEndsItsSessions() {
    String name = uniqueName();
    BrowserClient browser = registered(name);

    users.deleteById(users.findByUsernameIgnoreCase(name).orElseThrow().id());

    assertThat(isLoggedOut(browser)).isTrue();
    assertThat(browser.get("/api/rounds/mine").status()).isEqualTo(401);
  }

  @Test
  void anAccountThatStillExistsKeepsItsSessions() {
    String name = uniqueName();
    BrowserClient first = registered(name);
    BrowserClient second = loggedIn(name);

    assertThat(first.get("/api/rounds/mine").status()).isEqualTo(200);
    assertThat(second.get("/api/rounds/mine").status()).isEqualTo(200);
  }
}
