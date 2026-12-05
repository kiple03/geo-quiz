package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import io.github.kiple03.geoquiz.account.AccountTokens.Used;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Locale;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A player's email address (ADR 0017): only a confirmed one is stored on the account; a new one
 * waits in its confirmation link. The callers check the player's password first.
 */
@Service
public class EmailService {

  private final UserRepository users;
  private final AccountTokens tokens;
  private final AccountMails mails;
  private final RateLimits limits;
  private final JdbcClient jdbc;

  EmailService(
      UserRepository users,
      AccountTokens tokens,
      AccountMails mails,
      RateLimits limits,
      JdbcClient jdbc) {
    this.users = users;
    this.tokens = tokens;
    this.mails = mails;
    this.limits = limits;
    this.jdbc = jdbc;
  }

  /**
   * Sends a confirmation link to the new address, replacing any earlier link. The account keeps its
   * confirmed address until the link is used. Takes a token from the mail limits per account and
   * per recipient (ADR 0017), and gives them back if nothing is sent.
   *
   * @param email checked against {@link EmailAddress}
   * @throws InvalidFieldsException if it is the account's address already
   * @throws TooManyRequestsException if a mail limit refuses
   * @throws AccountGoneException if the account was deleted meanwhile
   */
  public void sendConfirmation(AccountUser player, String email) {
    User user =
        users
            .findById(player.id())
            .filter(u -> u.username().equals(player.getUsername()))
            .orElseThrow(() -> new AccountGoneException(player.id()));
    if (email.equalsIgnoreCase(user.email())) {
      throw new InvalidFieldsException(Map.of("email", "is already your email address"));
    }
    String account = user.username().toLowerCase(Locale.ROOT);
    String recipient = email.toLowerCase(Locale.ROOT);
    limits.mailAccount().take(account);
    String token;
    try {
      limits.mailRecipient().take(recipient);
      try {
        token = tokens.create(user.id(), Purpose.CONFIRM_EMAIL, email);
      } catch (RuntimeException e) {
        limits.mailRecipient().giveBack(recipient);
        throw e;
      }
    } catch (RuntimeException e) {
      limits.mailAccount().giveBack(account);
      if (e instanceof DataIntegrityViolationException) throw new AccountGoneException(player.id());
      throw e;
    }
    mails.confirmEmail(email, user.username(), token);
  }

  /** The address now confirmed, and the one it replaced (null: none), for the notice. */
  public record Confirmed(String username, String email, String previous) {}

  /**
   * Makes the link's address the account's. Works without a login: the link may be opened on
   * another device. Also makes a reset link sent to the old address unusable.
   *
   * @throws InvalidLinkException if the link is unknown, expired or used
   * @throws EmailTakenException if another account has the address; the link stays usable
   */
  @Transactional
  public Confirmed confirm(String token) {
    Used used = tokens.use(token, Purpose.CONFIRM_EMAIL).orElseThrow(InvalidLinkException::new);
    // Locked, so a removal or another confirmation at the same time waits for this one.
    record Account(String username, String email) {}
    Account before =
        jdbc.sql("SELECT username, email FROM users WHERE id = :id FOR UPDATE")
            .param("id", used.userId())
            .query((rows, n) -> new Account(rows.getString("username"), rows.getString("email")))
            .single(); // the token cascades with the account, so the account is there
    try {
      jdbc.sql("UPDATE users SET email = :email WHERE id = :id")
          .param("email", used.email())
          .param("id", used.userId())
          .update();
    } catch (DuplicateKeyException e) {
      // Rolls back, so the token is back too: usable again once the address is free.
      throw new EmailTakenException();
    }
    tokens.delete(used.userId(), Purpose.RESET_PASSWORD);
    return new Confirmed(before.username(), used.email(), before.email());
  }

  /**
   * Removes the confirmed address, and cancels a confirmation and a reset that are waiting.
   *
   * @return the removed address, null if there was none
   * @throws AccountGoneException if the account was deleted meanwhile
   */
  @Transactional
  public String remove(AccountUser player) {
    record Account(String email) {}
    String removed =
        jdbc.sql("SELECT email FROM users WHERE id = :id AND username = :username FOR UPDATE")
            .param("id", player.id())
            .param("username", player.getUsername())
            .query((rows, n) -> new Account(rows.getString("email")))
            .optional()
            .orElseThrow(() -> new AccountGoneException(player.id()))
            .email();
    jdbc.sql("UPDATE users SET email = NULL WHERE id = :id").param("id", player.id()).update();
    tokens.delete(player.id(), Purpose.CONFIRM_EMAIL);
    tokens.delete(player.id(), Purpose.RESET_PASSWORD);
    return removed;
  }
}
