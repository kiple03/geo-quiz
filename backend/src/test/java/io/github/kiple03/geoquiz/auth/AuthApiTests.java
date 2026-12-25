package io.github.kiple03.geoquiz.auth;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.auth.BrowserClient.Credentials;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import java.time.Duration;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** Register, log in, log out and the session, end to end over HTTP (ADR 0011). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AuthApiTests {

  private static final String PASSWORD = "correct horse";

  @LocalServerPort private int port;
  @Autowired private UserRepository users;

  private BrowserClient browser;

  @BeforeEach
  void newBrowser() {
    browser = new BrowserClient(port);
  }

  /** The database is shared by all tests, so each one registers its own names. */
  private static String uniqueName() {
    return "u" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  @Test
  void anonymousSessionHasNoUserAndSetsTheCsrfCookie() {
    Response response = browser.get("/api/session");

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.json().get("user").isNull()).isTrue();
    assertThat(browser.cookie("XSRF-TOKEN")).isPresent();
    // Readable by the frontend's JavaScript, so it can copy it into the header.
    assertThat(response.setCookie("XSRF-TOKEN").orElseThrow())
        .doesNotContainIgnoringCase("HttpOnly")
        .containsIgnoringCase("SameSite=Lax");
  }

  @Test
  void registeringLogsInWithAnHttpOnlySessionCookieThatOutlastsTheBrowser() {
    String name = uniqueName();
    browser.get("/api/session");

    Response response = browser.post("/api/auth/register", new Credentials(name, PASSWORD));

    assertThat(response.status()).isEqualTo(201);
    assertThat(response.json().get("username").asString()).isEqualTo(name);
    // ADR 0045: 400 days, so the server's 90 days without a visit decide when a login ends.
    assertThat(response.setCookie("JSESSIONID").orElseThrow())
        .containsIgnoringCase("HttpOnly")
        .containsIgnoringCase("SameSite=Lax")
        .containsIgnoringCase("Max-Age=" + Duration.ofDays(400).toSeconds());
    assertThat(browser.get("/api/session").json().at("/user/username").asString()).isEqualTo(name);
  }

  @Test
  void passwordsAreStoredHashed() {
    String name = uniqueName();
    browser.register(name, PASSWORD);

    String hash = users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash();
    assertThat(hash).startsWith("{bcrypt}").doesNotContain(PASSWORD);
  }

  @Test
  void usernamesAreUniqueIgnoringCase() {
    String name = uniqueName();
    browser.register(name, PASSWORD);

    BrowserClient other = new BrowserClient(port);
    other.get("/api/session");
    Response response =
        other.post("/api/auth/register", new Credentials(name.toUpperCase(), PASSWORD));

    assertThat(response.status()).isEqualTo(409);
    assertThat(response.json().at("/errors/username").asString()).isEqualTo("is taken");
  }

  static Stream<Arguments> invalidRegistrations() {
    String ok = "valid_name";
    return Stream.of(
        Arguments.of("ab", PASSWORD, "username"),
        Arguments.of("a".repeat(21), PASSWORD, "username"),
        Arguments.of("has space", PASSWORD, "username"),
        Arguments.of("émile", PASSWORD, "username"),
        Arguments.of(ok, "short", "password"),
        // 73 bytes; bcrypt would ignore the last one.
        Arguments.of(ok, "a".repeat(73), "password"),
        // 37 characters, but 74 bytes in UTF-8.
        Arguments.of(ok, "é".repeat(37), "password"),
        // ADR 0065: names of the site and its people, and passwords anyone would try.
        Arguments.of("Admin", PASSWORD, "username"),
        Arguments.of("Hitler88", PASSWORD, "username"),
        Arguments.of("Paper-Globe", PASSWORD, "username"),
        Arguments.of(ok, "Password123", "password"),
        Arguments.of(ok, "Paper_Globe", "password"),
        Arguments.of(ok, "VALID_name", "password"));
  }

  @ParameterizedTest
  @MethodSource("invalidRegistrations")
  void invalidRegistrationsListTheField(String username, String password, String field) {
    browser.get("/api/session");

    Response response = browser.post("/api/auth/register", new Credentials(username, password));

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.raw().headers().firstValue("Content-Type"))
        .hasValue("application/problem+json");
    assertThat(response.json().at("/errors").propertyNames()).containsExactly(field);
  }

  /** Spaces are allowed anywhere in a password; one of only spaces must work for login too. */
  @Test
  void aPasswordOfOnlySpacesCanLogInAfterRegistering() {
    String name = uniqueName();
    browser.register(name, "        ");
    browser.post("/api/auth/logout", "");
    browser.get("/api/session");

    Response login = browser.post("/api/auth/login", new Credentials(name, "        "));

    assertThat(login.status()).isEqualTo(200);
  }

  @Test
  void passwordOfExactly72BytesIsAccepted() {
    browser.get("/api/session");
    Response response =
        browser.post("/api/auth/register", new Credentials(uniqueName(), "é".repeat(36)));
    assertThat(response.status()).isEqualTo(201);
  }

  @Test
  void loginIgnoresCaseAndAnswersWithTheStoredName() {
    String name = uniqueName() + "Ab";
    browser.register(name, PASSWORD);

    BrowserClient other = new BrowserClient(port);
    other.get("/api/session");
    Response response =
        other.post("/api/auth/login", new Credentials(name.toLowerCase(), PASSWORD));

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.json().get("username").asString()).isEqualTo(name);
    assertThat(other.get("/api/session").json().at("/user/username").asString()).isEqualTo(name);
  }

  /**
   * Session fixation: anonymous visitors have no session, but a session id someone else knows (an
   * attacker's own, planted in the browser) must not become the victim's login.
   */
  @Test
  void loginIntoAnExistingSessionChangesItsId() {
    String victim = uniqueName();
    new BrowserClient(port).register(victim, PASSWORD);
    browser.register(uniqueName(), PASSWORD);
    String knownSessionId = browser.cookie("JSESSIONID").orElseThrow();

    assertThat(browser.post("/api/auth/login", new Credentials(victim, PASSWORD)).status())
        .isEqualTo(200);

    assertThat(browser.cookie("JSESSIONID")).isPresent().get().isNotEqualTo(knownSessionId);
    assertThat(browser.get("/api/session").json().at("/user/username").asString())
        .isEqualTo(victim);
  }

  @Test
  void wrongPasswordAndUnknownUserGetTheSameAnswer() {
    String name = uniqueName();
    browser.register(name, PASSWORD);
    BrowserClient other = new BrowserClient(port);
    other.get("/api/session");

    Response wrongPassword = other.post("/api/auth/login", new Credentials(name, "wrong pass"));
    Response unknownUser = other.post("/api/auth/login", new Credentials(uniqueName(), PASSWORD));
    // Longer than bcrypt reads: still just a failed login, not an error.
    Response longPassword = other.post("/api/auth/login", new Credentials(name, "x".repeat(200)));

    for (Response response : new Response[] {wrongPassword, unknownUser, longPassword}) {
      assertThat(response.status()).isEqualTo(401);
      assertThat(response.json().get("detail").asString()).isEqualTo("Wrong username or password.");
    }
    assertThat(other.get("/api/session").json().get("user").isNull()).isTrue();
  }

  @Test
  void logoutEndsTheSession() {
    browser.register(uniqueName(), PASSWORD);

    Response response = browser.post("/api/auth/logout", "");

    assertThat(response.status()).isEqualTo(204);
    assertThat(browser.get("/api/session").json().get("user").isNull()).isTrue();
  }

  @Test
  void postsWithoutTheCsrfTokenAreRefused() {
    browser.get("/api/session");

    Response register =
        browser.postWithoutCsrfToken("/api/auth/register", new Credentials(uniqueName(), PASSWORD));

    assertThat(register.status()).isEqualTo(403);
    assertThat(register.json().get("detail").asString()).contains("security token");
  }

  @Test
  void logoutWithoutTheCsrfTokenKeepsTheSession() {
    String name = uniqueName();
    browser.register(name, PASSWORD);

    assertThat(browser.postWithoutCsrfToken("/api/auth/logout", "").status()).isEqualTo(403);
    assertThat(browser.get("/api/session").json().at("/user/username").asString()).isEqualTo(name);
  }

  /** Login replaces the CSRF token; its response must carry the new one for the next POST. */
  @Test
  void theNextPostAfterLoginWorksWithoutReloadingTheSession() {
    String name = uniqueName();
    browser.register(name, PASSWORD);
    browser.post("/api/auth/logout", "");
    browser.get("/api/session");
    browser.post("/api/auth/login", new Credentials(name, PASSWORD));

    assertThat(browser.post("/api/auth/logout", "").status()).isEqualTo(204);
  }

  @Test
  void endpointsNotListedAsPublicNeedALogin() {
    Response response = browser.get("/api/anything-else");

    assertThat(response.status()).isEqualTo(401);
    assertThat(response.raw().headers().firstValue("Content-Type"))
        .hasValue("application/problem+json");
    assertThat(response.raw().headers().firstValue("Location")).isEmpty();
  }
}
