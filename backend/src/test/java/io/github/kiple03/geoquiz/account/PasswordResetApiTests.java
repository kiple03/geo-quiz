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
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Password reset by email over HTTP (ADR 0017). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class PasswordResetApiTests {

  private static final String PASSWORD = "correct horse";
  private static final String NEW_PASSWORD = "battery staple";

  @LocalServerPort private int port;
  @Autowired private RecordingMailer mailer;
  @Autowired private JdbcClient jdbc;
  @Autowired private Clock clock;

  private BrowserClient browser() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session"); // the CSRF cookie
    return browser;
  }

  /** A logged-in player whose address is confirmed. */
  private BrowserClient withEmail(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);
    return browser;
  }

  private Response requestReset(String account) {
    return browser().post("/api/auth/password-reset", Map.of("account", account));
  }

  /** Asks for a reset and returns the token from the mail. */
  private String resetToken(String account, String email) {
    int before = mailer.to(email).size();
    assertThat(requestReset(account).status()).isEqualTo(202);
    assertThat(mailer.to(email)).hasSize(before + 1);
    return RecordingMailer.token(mailer.last(email).orElseThrow());
  }

  private Response reset(BrowserClient browser, String token, String password) {
    return browser.post(
        "/api/auth/password-reset/confirm", Map.of("token", token, "password", password));
  }

  private int logIn(String name, String password) {
    return browser().post("/api/auth/login", new Credentials(name, password)).status();
  }

  private static boolean isLoggedOut(BrowserClient browser) {
    return browser.get("/api/session").json().get("user").isNull();
  }

  @Test
  void aResetLinkSetsANewPasswordAndEndsEverySession() {
    String name = uniqueName();
    BrowserClient other = withEmail(name);
    String token = resetToken(name, addressOf(name));

    BrowserClient resetting = browser();
    Response response = reset(resetting, token, NEW_PASSWORD);

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.json().get("username").asString()).isEqualTo(name);
    assertThat(logIn(name, PASSWORD)).isEqualTo(401);
    assertThat(logIn(name, NEW_PASSWORD)).isEqualTo(200);
    // The session that was logged in before has ended; the reset didn't log in.
    assertThat(isLoggedOut(other)).isTrue();
    assertThat(isLoggedOut(resetting)).isTrue();
    // The account's address is told.
    Mail notice = mailer.last(addressOf(name)).orElseThrow();
    assertThat(notice.subject()).isEqualTo("Your Paper Globe password was changed");
    assertThat(notice.text()).contains("every device").doesNotContain("other device");
  }

  @Test
  void aResetCancelsAnAddressWaitingForConfirmation() {
    String name = uniqueName();
    BrowserClient browser = withEmail(name);
    String pending = requestConfirmation(browser, PASSWORD, "new." + addressOf(name), mailer);
    String token = resetToken(name, addressOf(name));

    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(200);

    Response confirm = browser().post("/api/auth/confirm-email", Map.of("token", pending));
    assertThat(confirm.status()).isEqualTo(400);
  }

  @Test
  void aTooLongRequestIsAFieldError() {
    Response response = requestReset("a".repeat(255));

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("account").asString()).isEqualTo("is too long");
  }

  @Test
  void theMailNamesTheAccountAndLinksToTheSite() {
    String name = uniqueName();
    withEmail(name);

    resetToken(name, addressOf(name));

    Mail mail = mailer.last(addressOf(name)).orElseThrow();
    assertThat(mail.subject()).isEqualTo("Reset your Paper Globe password");
    assertThat(mail.text())
        .contains("\"" + name + "\"")
        .contains("within 30 minutes")
        .contains("http://localhost:5173/reset-password#token=");
  }

  @Test
  void aResetCanBeAskedForByEmailAddressIgnoringCase() {
    String name = uniqueName();
    withEmail(name);

    String token = resetToken(addressOf(name).toUpperCase(), addressOf(name));

    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(200);
  }

  @Test
  void theAnswerIsTheSameWhenNothingIsSent() {
    String withoutEmail = uniqueName();
    new BrowserClient(port).register(withoutEmail, PASSWORD);
    int before = mailer.count();

    for (String account :
        new String[] {withoutEmail, uniqueName(), "nobody@example.org", "not a name!", "x@y"}) {
      Response response = requestReset(account);
      assertThat(response.status()).as(account).isEqualTo(202);
      assertThat(response.body()).as(account).isEmpty();
    }

    assertThat(mailer.count()).isEqualTo(before);
  }

  @Test
  void aPendingAddressGetsNoResetMail() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    EmailFixtures.requestConfirmation(browser, PASSWORD, addressOf(name), mailer);
    int before = mailer.count();

    assertThat(requestReset(name).status()).isEqualTo(202);
    assertThat(requestReset(addressOf(name)).status()).isEqualTo(202);

    assertThat(mailer.count()).isEqualTo(before);
  }

  @Test
  void aLinkWorksOnce() {
    String name = uniqueName();
    withEmail(name);
    String token = resetToken(name, addressOf(name));
    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(200);

    Response again = reset(browser(), token, "another password");

    assertThat(again.status()).isEqualTo(400);
    assertThat(again.json().get("errors").get("token").asString())
        .isEqualTo("has expired or was already used");
    assertThat(logIn(name, NEW_PASSWORD)).isEqualTo(200);
  }

  @Test
  void anExpiredLinkIsRefused() {
    String name = uniqueName();
    withEmail(name);
    String token = resetToken(name, addressOf(name));
    // By the server's clock, which checks expiry, not the database's: the two can differ by more
    // than a second (Docker under WSL), which made this test flaky.
    jdbc.sql(
            """
            UPDATE account_tokens SET expires_at = :past
            WHERE user_id = (SELECT id FROM users WHERE username = :name)
            """)
        .param("past", OffsetDateTime.ofInstant(clock.instant().minusSeconds(1), ZoneOffset.UTC))
        .param("name", name)
        .update();

    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(400);
    assertThat(logIn(name, PASSWORD)).isEqualTo(200);
  }

  @Test
  void upToThreeLinksStayLiveAndAFourthReplacesTheOldest() {
    // A reset asked for by someone else doesn't kill the link the owner is about to open.
    String name = uniqueName();
    withEmail(name);
    String first = resetToken(name, addressOf(name));
    String second = resetToken(name, addressOf(name));
    String third = resetToken(name, addressOf(name));
    String fourth = resetToken(name, addressOf(name));

    assertThat(reset(browser(), first, NEW_PASSWORD).status()).isEqualTo(400);
    assertThat(reset(browser(), second, NEW_PASSWORD).status()).isEqualTo(200);
    // A new password ends the account's other links.
    assertThat(reset(browser(), third, "third password").status()).isEqualTo(400);
    assertThat(reset(browser(), fourth, "third password").status()).isEqualTo(400);
  }

  @Test
  void anInvalidPasswordDoesNotUseUpTheLink() {
    String name = uniqueName();
    withEmail(name);
    String token = resetToken(name, addressOf(name));

    Response tooShort = reset(browser(), token, "short");

    assertThat(tooShort.status()).isEqualTo(400);
    assertThat(tooShort.json().get("errors").get("password").asString())
        .isEqualTo("must be at least 8 characters long");
    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(200);
  }

  @Test
  void malformedTokensAreRefusedLikeUnknownOnes() {
    for (String token : new String[] {"", "x", "a".repeat(43), "a".repeat(100), "../../etc"}) {
      Response response = reset(browser(), token, NEW_PASSWORD);
      assertThat(response.status()).as(token).isEqualTo(400);
      assertThat(response.json().get("errors").has("token")).as(token).isTrue();
    }
  }

  @Test
  void aConfirmationLinkIsNoResetLink() {
    String name = uniqueName();
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    String confirmation =
        EmailFixtures.requestConfirmation(browser, PASSWORD, addressOf(name), mailer);

    assertThat(reset(browser(), confirmation, NEW_PASSWORD).status()).isEqualTo(400);
  }

  @Test
  void deletingTheAccountDeletesItsLinks() {
    String name = uniqueName();
    BrowserClient browser = withEmail(name);
    String token = resetToken(name, addressOf(name));

    assertThat(browser.post("/api/account/delete", Map.of("password", PASSWORD)).status())
        .isEqualTo(204);

    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(400);
  }

  @Test
  void theEndpointsNeedTheCsrfHeaderLikeEveryPost() {
    BrowserClient browser = browser();

    assertThat(
            browser
                .postWithoutCsrfToken("/api/auth/password-reset", Map.of("account", "x"))
                .status())
        .isEqualTo(403);
  }

  /** ADR 0065. */
  @Test
  void aCommonPasswordOrTheUsernameIsRefusedAndTheLinkStillWorks() {
    String name = uniqueName();
    withEmail(name);
    String token = resetToken(name, addressOf(name));

    for (String password : new String[] {"password", name}) {
      Response refused = reset(browser(), token, password);
      assertThat(refused.status()).as(password).isEqualTo(400);
      assertThat(refused.json().get("errors").propertyNames()).containsExactly("password");
    }

    assertThat(reset(browser(), token, NEW_PASSWORD).status()).isEqualTo(200);
  }
}
