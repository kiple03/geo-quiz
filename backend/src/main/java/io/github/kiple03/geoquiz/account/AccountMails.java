package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import io.github.kiple03.geoquiz.mail.Mail;
import io.github.kiple03.geoquiz.mail.MailProperties;
import io.github.kiple03.geoquiz.mail.Mailer;
import org.springframework.stereotype.Component;

/**
 * The mail the account features send (ADR 0017), as plain text. Links carry the token in the
 * fragment ({@code #token=}), which browsers never send to a server, so it stays out of access logs
 * and Referer headers.
 */
@Component
public class AccountMails {

  private final Mailer mailer;
  private final MailProperties properties;

  AccountMails(Mailer mailer, MailProperties properties) {
    this.mailer = mailer;
    this.properties = properties;
  }

  void passwordReset(String to, String username, String token) {
    send(
        to,
        "Reset your Paper Globe password",
        """
        Hi %s,

        Someone asked to reset the password of your Paper Globe account "%s". To choose a new \
        password, open this link within %s:

        %s

        The link works once. If you didn't ask for this, ignore this mail: your password stays \
        as it is.
        """
            .formatted(
                username,
                username,
                lifetime(Purpose.RESET_PASSWORD),
                properties.link("/reset-password#token=" + token)));
  }

  void confirmEmail(String to, String username, String token) {
    send(
        to,
        "Confirm your email address for Paper Globe",
        """
        Hi %s,

        To use this address for your Paper Globe account "%s", open this link within %s and \
        confirm it:

        %s

        With a confirmed address you can reset your password if you forget it. If you didn't \
        ask for this, ignore this mail: the address won't be added.
        """
            .formatted(
                username,
                username,
                lifetime(Purpose.CONFIRM_EMAIL),
                properties.link("/confirm-email#token=" + token)));
  }

  /**
   * @param fromAccountScreen changed while logged in: that device stays logged in and every other
   *     one is logged out; a reset logs out every device
   */
  public void passwordChanged(String to, String username, boolean fromAccountScreen) {
    String devices = fromAccountScreen ? "every other device" : "every device";
    send(
        to,
        "Your Paper Globe password was changed",
        """
        Hi %s,

        The password of your Paper Globe account "%s" was just changed, and %s that was \
        logged in has been logged out.

        If you didn't do this, reset your password at %s and check the email address on your \
        account.
        """
            .formatted(username, username, devices, properties.link("/forgot-password")));
  }

  /** To the old address, when it is replaced ({@code newAddress}) or removed (null). */
  public void emailChanged(String to, String username, String newAddress) {
    String what =
        newAddress == null
            ? "This address was removed from your Paper Globe account \"%s\".".formatted(username)
            : "Your Paper Globe account \"%s\" now uses another email address (%s)."
                .formatted(username, masked(newAddress));
    send(
        to,
        "Your Paper Globe email address was changed",
        """
        Hi %s,

        %s Password reset mail no longer comes here.

        If you didn't do this, log in at %s and change your password.
        """
            .formatted(username, what, properties.link("/login")));
  }

  /**
   * An address with all but the first letter of its local part hidden: {@code n…@example.org}.
   * Enough for the owner to recognise it, without telling a reader of the old mailbox (which may be
   * why the address changed) where the account's mail now goes.
   */
  static String masked(String address) {
    int at = address.lastIndexOf('@');
    return address.charAt(0) + "…" + address.substring(at);
  }

  private void send(String to, String subject, String text) {
    mailer.send(new Mail(to, subject, text));
  }

  private static String lifetime(Purpose purpose) {
    long minutes = purpose.lifetime().toMinutes();
    return minutes % 60 == 0 ? minutes / 60 + " hours" : minutes + " minutes";
  }
}
