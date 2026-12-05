package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.mail.RecordingMailer;
import java.util.Map;
import java.util.UUID;

/** Accounts with an email address, for the tests of ADR 0017. */
public final class EmailFixtures {

  private EmailFixtures() {}

  public static String uniqueName() {
    return "e" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  public static String addressOf(String name) {
    return name + "@example.org";
  }

  /** Asks for a confirmation link for the logged-in player and returns its token. */
  public static String requestConfirmation(
      BrowserClient browser, String password, String email, RecordingMailer mailer) {
    Response response =
        browser.post("/api/account/email", Map.of("email", email, "password", password));
    assertThat(response.status()).as(response.body()).isEqualTo(202);
    return RecordingMailer.token(mailer.last(email).orElseThrow());
  }

  /** Gives the logged-in player this confirmed address. */
  public static void confirmEmail(
      BrowserClient browser, String password, String email, RecordingMailer mailer) {
    String token = requestConfirmation(browser, password, email, mailer);
    Response confirmed = browser.post("/api/auth/confirm-email", Map.of("token", token));
    assertThat(confirmed.status()).as(confirmed.body()).isEqualTo(200);
  }
}
