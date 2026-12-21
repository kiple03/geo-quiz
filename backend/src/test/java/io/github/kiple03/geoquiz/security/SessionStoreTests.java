package io.github.kiple03.geoquiz.security;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import java.time.Duration;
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

/** Login sessions live in the database (ADR 0033), so they outlast the backend. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class SessionStoreTests {

  private static final String PASSWORD = "correct horse";

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;

  private final String name = "s" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  private BrowserClient browser;

  @BeforeEach
  void registered() {
    browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
  }

  private int storedSessions() {
    return jdbc.sql("SELECT count(*) FROM spring_session WHERE principal_name = :name")
        .param("name", name)
        .query(Integer.class)
        .single();
  }

  private boolean isLoggedIn() {
    BrowserClient.Response session = browser.get("/api/session");
    assertThat(session.status()).isEqualTo(200);
    return !session.json().get("user").isNull();
  }

  @Test
  void aLoginIsARowInTheDatabaseAndEndsWithIt() {
    assertThat(storedSessions()).isEqualTo(1);
    assertThat(isLoggedIn()).isTrue();

    jdbc.sql("DELETE FROM spring_session WHERE principal_name = :name")
        .param("name", name)
        .update();

    assertThat(isLoggedIn()).isFalse();
  }

  /** ADR 0045: each visit starts the 90 days again. */
  @Test
  void aLoginEndsAfter90DaysWithoutAVisit() {
    assertThat(
            jdbc.sql(
                    "SELECT max_inactive_interval FROM spring_session WHERE principal_name = :name")
                .param("name", name)
                .query(Integer.class)
                .single())
        .isEqualTo(Duration.ofDays(90).toSeconds());
  }

  @Test
  void visitorsWithoutALoginStoreNothing() {
    int before = jdbc.sql("SELECT count(*) FROM spring_session").query(Integer.class).single();

    new BrowserClient(port).get("/api/session");

    assertThat(jdbc.sql("SELECT count(*) FROM spring_session").query(Integer.class).single())
        .isEqualTo(before);
  }

  @Test
  void loggingInAgainReplacesTheSession() {
    browser.post("/api/auth/login", new BrowserClient.Credentials(name, PASSWORD));

    assertThat(storedSessions()).isEqualTo(1);
    assertThat(isLoggedIn()).isTrue();
  }

  /** E.g. written by an older version of Spring Security: logged out, not an error for 90 days. */
  @Test
  void aSessionThatCannotBeReadCountsAsLoggedOut() {
    jdbc.sql(
            """
            UPDATE spring_session_attributes SET attribute_bytes = '\\x0badc0de'
            WHERE session_primary_id IN
                (SELECT primary_id FROM spring_session WHERE principal_name = :name)
            """)
        .param("name", name)
        .update();

    assertThat(isLoggedIn()).isFalse();
    assertThat(
            browser.post("/api/auth/login", new BrowserClient.Credentials(name, PASSWORD)).status())
        .isEqualTo(200);
    assertThat(isLoggedIn()).isTrue();
  }

  /** The login in the stale session's own request: the old row is gone, so it needs a new one. */
  @Test
  void loggingInWithTheCookieOfAnEndedSessionWorks() {
    jdbc.sql("UPDATE users SET password_version = password_version + 1 WHERE username = :name")
        .param("name", name)
        .update();

    BrowserClient.Response login =
        browser.post("/api/auth/login", new BrowserClient.Credentials(name, PASSWORD));

    assertThat(login.status()).isEqualTo(200);
    assertThat(isLoggedIn()).isTrue();
    assertThat(storedSessions()).isEqualTo(1);
  }

  @Test
  void deletingTheAccountRemovesAllItsSessions() {
    BrowserClient other = new BrowserClient(port);
    other.get("/api/session");
    other.post("/api/auth/login", new BrowserClient.Credentials(name, PASSWORD));
    assertThat(storedSessions()).isEqualTo(2);

    assertThat(browser.post("/api/account/delete", Map.of("password", PASSWORD)).status())
        .isEqualTo(204);

    assertThat(storedSessions()).isZero();
  }
}
