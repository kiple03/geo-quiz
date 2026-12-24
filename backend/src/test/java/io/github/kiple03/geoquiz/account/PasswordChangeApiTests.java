package io.github.kiple03.geoquiz.account;

import static io.github.kiple03.geoquiz.account.EmailFixtures.addressOf;
import static io.github.kiple03.geoquiz.account.EmailFixtures.confirmEmail;
import static io.github.kiple03.geoquiz.account.EmailFixtures.requestConfirmation;
import static io.github.kiple03.geoquiz.account.EmailFixtures.uniqueName;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Credentials;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.mail.Mail;
import io.github.kiple03.geoquiz.mail.RecordingMailer;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** Changing the password while logged in, over HTTP (ADR 0017). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class PasswordChangeApiTests {

  private static final String PASSWORD = "correct horse";
  private static final String NEW_PASSWORD = "battery staple";

  @LocalServerPort private int port;
  @Autowired private RecordingMailer mailer;

  private BrowserClient loggedIn(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    Response login = browser.post("/api/auth/login", new Credentials(name, PASSWORD));
    assertThat(login.status()).isEqualTo(200);
    return browser;
  }

  private static Response change(BrowserClient browser, String current, String next) {
    return browser.post(
        "/api/account/password", Map.of("currentPassword", current, "newPassword", next));
  }

  private int logIn(String name, String password) {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    return browser.post("/api/auth/login", new Credentials(name, password)).status();
  }

  private static boolean isLoggedIn(BrowserClient browser) {
    return !browser.get("/api/session").json().get("user").isNull();
  }

  @Test
  void aNewPasswordEndsTheOtherSessionsButNotThisOne() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    BrowserClient other = loggedIn(name);
    String sessionBefore = browser.cookie("JSESSIONID").orElseThrow();
    String tokenBefore = browser.cookie("XSRF-TOKEN").orElseThrow();

    Response response = change(browser, PASSWORD, NEW_PASSWORD);

    assertThat(response.status()).isEqualTo(204);
    // This session goes on, with a new id and a new CSRF token, both set in the answer.
    assertThat(browser.cookie("JSESSIONID").orElseThrow()).isNotEqualTo(sessionBefore);
    assertThat(browser.cookie("XSRF-TOKEN").orElseThrow()).isNotEqualTo(tokenBefore);
    assertThat(isLoggedIn(browser)).isTrue();
    assertThat(browser.get("/api/account").status()).isEqualTo(200);
    // A POST right away works with the new token.
    assertThat(change(browser, NEW_PASSWORD, "third password").status()).isEqualTo(204);
    // Every other session has ended.
    assertThat(isLoggedIn(other)).isFalse();
    assertThat(logIn(name, PASSWORD)).isEqualTo(401);
    assertThat(logIn(name, "third password")).isEqualTo(200);
  }

  @Test
  void aWrongCurrentPasswordIsAFieldError() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);

    Response response = change(browser, "wrong password", NEW_PASSWORD);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("currentPassword").asString())
        .isEqualTo("is wrong");
    assertThat(isLoggedIn(browser)).isTrue();
    assertThat(logIn(name, PASSWORD)).isEqualTo(200);
  }

  @Test
  void theNewPasswordFollowsTheAccountRules() {
    BrowserClient browser = new BrowserClient(port);
    browser.register(uniqueName(), PASSWORD);

    Response tooShort = change(browser, PASSWORD, "short");
    Response tooLong = change(browser, PASSWORD, "é".repeat(37));

    assertThat(tooShort.status()).isEqualTo(400);
    assertThat(tooShort.json().get("errors").get("newPassword").asString())
        .isEqualTo("must be at least 8 characters long");
    assertThat(tooLong.status()).isEqualTo(400);
    assertThat(tooLong.json().get("errors").has("newPassword")).isTrue();
  }

  @Test
  void theConfirmedAddressIsToldAndAResetLinkEnds() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);
    browser.post("/api/auth/password-reset", Map.of("account", name));
    String resetToken = RecordingMailer.token(mailer.last(addressOf(name)).orElseThrow());

    assertThat(change(browser, PASSWORD, NEW_PASSWORD).status()).isEqualTo(204);

    Mail notice = mailer.last(addressOf(name)).orElseThrow();
    assertThat(notice.subject()).isEqualTo("Your Paper Globe password was changed");
    // This device stays logged in.
    assertThat(notice.text()).contains("every other device");
    Response reset =
        browser.post(
            "/api/auth/password-reset/confirm",
            Map.of("token", resetToken, "password", "third password"));
    assertThat(reset.status()).isEqualTo(400);
  }

  @Test
  void aNewPasswordCancelsAnAddressWaitingForConfirmation() {
    // Whoever knew the old password may have asked for a link to their own address.
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    String pending = requestConfirmation(browser, PASSWORD, addressOf(name), mailer);

    assertThat(change(browser, PASSWORD, NEW_PASSWORD).status()).isEqualTo(204);

    assertThat(browser.get("/api/account").json().get("pendingEmail").isNull()).isTrue();
    Response confirm = browser.post("/api/auth/confirm-email", Map.of("token", pending));
    assertThat(confirm.status()).isEqualTo(400);
  }

  /** ADR 0065. */
  @Test
  void aCommonPasswordOrTheUsernameIsRefused() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);

    Response common = change(browser, PASSWORD, "12345678");
    Response username = change(browser, PASSWORD, name.toUpperCase());

    assertThat(common.status()).isEqualTo(400);
    assertThat(common.json().at("/errors/newPassword").asString())
        .isEqualTo("is too common. Please pick another");
    assertThat(username.status()).isEqualTo(400);
    assertThat(username.json().at("/errors/newPassword").asString())
        .isEqualTo("can't be your username");
    assertThat(logIn(name, PASSWORD)).isEqualTo(200);
  }
}
