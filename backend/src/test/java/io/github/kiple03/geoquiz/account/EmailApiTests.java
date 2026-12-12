package io.github.kiple03.geoquiz.account;

import static io.github.kiple03.geoquiz.account.EmailFixtures.addressOf;
import static io.github.kiple03.geoquiz.account.EmailFixtures.confirmEmail;
import static io.github.kiple03.geoquiz.account.EmailFixtures.requestConfirmation;
import static io.github.kiple03.geoquiz.account.EmailFixtures.uniqueName;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.mail.Mail;
import io.github.kiple03.geoquiz.mail.RecordingMailer;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import tools.jackson.databind.JsonNode;

/** A player's email address over HTTP (ADR 0017). */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class EmailApiTests {

  private static final String PASSWORD = "correct horse";

  @LocalServerPort private int port;
  @Autowired private RecordingMailer mailer;

  private BrowserClient registered(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, PASSWORD);
    return browser;
  }

  private static JsonNode account(BrowserClient browser) {
    Response response = browser.get("/api/account");
    assertThat(response.status()).isEqualTo(200);
    return response.json();
  }

  private static Response setEmail(BrowserClient browser, String email, String password) {
    Map<String, Object> body = new HashMap<>();
    body.put("email", email);
    body.put("password", password);
    return browser.post("/api/account/email", body);
  }

  private static Response removeEmail(BrowserClient browser, String password) {
    return browser.post("/api/account/email/remove", Map.of("password", password));
  }

  private Response confirm(String token) {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    return browser.post("/api/auth/confirm-email", Map.of("token", token));
  }

  @Test
  void aNewAccountHasNoAddress() {
    String name = uniqueName();

    JsonNode account = account(registered(name));

    assertThat(account.get("username").asString()).isEqualTo(name);
    assertThat(account.get("email").isNull()).isTrue();
    assertThat(account.get("pendingEmail").isNull()).isTrue();
  }

  @Test
  void anAddressIsOnlyTheAccountsOnceConfirmed() {
    String name = uniqueName();
    BrowserClient browser = registered(name);

    String token = requestConfirmation(browser, PASSWORD, addressOf(name), mailer);

    assertThat(account(browser).get("email").isNull()).isTrue();
    assertThat(account(browser).get("pendingEmail").asString()).isEqualTo(addressOf(name));
    Mail mail = mailer.last(addressOf(name)).orElseThrow();
    assertThat(mail.subject()).isEqualTo("Confirm your email address for Paper Globe");
    assertThat(mail.text())
        .contains("within 24 hours")
        .contains("http://localhost:5173/confirm-email#token=" + token);

    // Confirmed in another browser, without a login: the answer names the address only.
    Response confirmed = confirm(token);

    assertThat(confirmed.status()).isEqualTo(200);
    assertThat(confirmed.json().get("email").asString()).isEqualTo(addressOf(name));
    assertThat(confirmed.json().has("username")).isFalse();
    assertThat(account(browser).get("email").asString()).isEqualTo(addressOf(name));
    assertThat(account(browser).get("pendingEmail").isNull()).isTrue();
    assertThat(confirm(token).status()).isEqualTo(400);
  }

  @Test
  void aWrongPasswordChangesNothingAndSendsNothing() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    int before = mailer.count();

    Response response = setEmail(browser, addressOf(name), "wrong password");

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("password").asString()).isEqualTo("is wrong");
    assertThat(mailer.count()).isEqualTo(before);
    // The session is fine: a wrong password is no 401.
    assertThat(account(browser).get("username").asString()).isEqualTo(name);
  }

  @Test
  void anInvalidAddressIsRefused() {
    BrowserClient browser = registered(uniqueName());

    for (String email :
        new String[] {"", "no-at-sign", "a@b", "a b@example.org", "ä@example.org", "a@-x.org"}) {
      Response response = setEmail(browser, email, PASSWORD);
      assertThat(response.status()).as(email).isEqualTo(400);
      assertThat(response.json().get("errors").get("email").asString())
          .as(email)
          .isEqualTo("is not an email address");
    }
    Response tooLong = setEmail(browser, "a".repeat(250) + "@x.org", PASSWORD);
    assertThat(tooLong.status()).isEqualTo(400);
  }

  @Test
  void theConfirmedAddressCanNotBeAskedForAgain() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);

    Response response = setEmail(browser, addressOf(name).toUpperCase(), PASSWORD);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("email").asString())
        .isEqualTo("is already your email address");
  }

  @Test
  void anAddressOnAnotherAccountIsRefusedWhenConfirmedAndTheLinkStaysUsable() {
    String first = uniqueName();
    String shared = addressOf(first);
    BrowserClient firstBrowser = registered(first);
    confirmEmail(firstBrowser, PASSWORD, shared, mailer);
    BrowserClient second = registered(uniqueName());
    // Entering it tells nothing: a link is sent as for any address.
    String token = requestConfirmation(second, PASSWORD, shared.toUpperCase(), mailer);

    Response taken = confirm(token);

    assertThat(taken.status()).isEqualTo(409);
    assertThat(taken.json().get("errors").get("email").asString())
        .isEqualTo("is on another account");
    // Once the first account lets it go, the same link works.
    assertThat(removeEmail(firstBrowser, PASSWORD).status()).isEqualTo(204);
    assertThat(confirm(token).status()).isEqualTo(200);
  }

  @Test
  void changingTheAddressTellsTheOldOneAndEndsItsResetLink() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);
    browser.post("/api/auth/password-reset", Map.of("account", name));
    String resetToken = RecordingMailer.token(mailer.last(addressOf(name)).orElseThrow());
    String newAddress = "new." + addressOf(name);

    confirmEmail(browser, PASSWORD, newAddress, mailer);

    assertThat(account(browser).get("email").asString()).isEqualTo(newAddress);
    Mail notice = mailer.last(addressOf(name)).orElseThrow();
    assertThat(notice.subject()).isEqualTo("Your Paper Globe email address was changed");
    // Masked: the old mailbox may be why the address changed.
    assertThat(notice.text()).contains("n…@example.org").doesNotContain(newAddress);
    Response reset =
        browser.post(
            "/api/auth/password-reset/confirm",
            Map.of("token", resetToken, "password", "battery staple"));
    assertThat(reset.status()).isEqualTo(400);
  }

  @Test
  void removingTheAddressTellsItAndCancelsWaitingLinks() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);
    String pending = requestConfirmation(browser, PASSWORD, "other." + addressOf(name), mailer);

    assertThat(removeEmail(browser, PASSWORD).status()).isEqualTo(204);

    assertThat(account(browser).get("email").isNull()).isTrue();
    assertThat(account(browser).get("pendingEmail").isNull()).isTrue();
    assertThat(mailer.last(addressOf(name)).orElseThrow().text())
        .contains("This address was removed");
    assertThat(confirm(pending).status()).isEqualTo(400);
  }

  @Test
  void removingNeedsThePasswordToo() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);

    assertThat(removeEmail(browser, "wrong password").status()).isEqualTo(400);

    assertThat(account(browser).get("email").asString()).isEqualTo(addressOf(name));
  }

  @Test
  void aRequestWithoutAnAddressIsRefusedAndRemovesNothing() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    confirmEmail(browser, PASSWORD, addressOf(name), mailer);

    Response response = setEmail(browser, null, PASSWORD);

    assertThat(response.status()).isEqualTo(400);
    assertThat(response.json().get("errors").get("email").asString()).isEqualTo("is required");
    assertThat(account(browser).get("email").asString()).isEqualTo(addressOf(name));
  }

  @Test
  void removingCancelsAnAddressWaitingForConfirmationWithoutAMail() {
    String name = uniqueName();
    BrowserClient browser = registered(name);
    String pending = requestConfirmation(browser, PASSWORD, addressOf(name), mailer);
    int mails = mailer.count();

    assertThat(removeEmail(browser, PASSWORD).status()).isEqualTo(204);

    assertThat(account(browser).get("pendingEmail").isNull()).isTrue();
    assertThat(mailer.count()).isEqualTo(mails);
    assertThat(confirm(pending).status()).isEqualTo(400);
  }

  @Test
  void theAccountEndpointsNeedALogin() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");

    assertThat(browser.get("/api/account").status()).isEqualTo(401);
    assertThat(setEmail(browser, "a@example.org", PASSWORD).status()).isEqualTo(401);
    assertThat(removeEmail(browser, PASSWORD).status()).isEqualTo(401);
    assertThat(
            browser
                .post(
                    "/api/account/password",
                    Map.of("currentPassword", PASSWORD, "newPassword", "battery staple"))
                .status())
        .isEqualTo(401);
  }
}
