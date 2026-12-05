package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountTokens.LockedAccount;
import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import io.github.kiple03.geoquiz.account.AccountTokens.Used;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionOperations;

/**
 * A player's email address (ADR 0017): only a confirmed one is stored on the account; a new one
 * waits in its confirmation link. The callers check the player's password first.
 */
@Service
public class EmailService {

  private final AccountTokens tokens;
  private final AccountMails mails;
  private final RateLimits limits;
  private final JdbcClient jdbc;
  private final TransactionOperations transactions;

  EmailService(
      AccountTokens tokens,
      AccountMails mails,
      RateLimits limits,
      JdbcClient jdbc,
      TransactionOperations transactions) {
    this.tokens = tokens;
    this.mails = mails;
    this.limits = limits;
    this.jdbc = jdbc;
    this.transactions = transactions;
  }

  /**
   * Sends a confirmation link to the new address, replacing any earlier link. The account keeps its
   * confirmed address until the link is used.
   *
   * <p>Two limits (ADR 0017), both their own, not shared with reset mail. Confirmation mail per
   * account is visible (429): the player is asking for their own mail, and no one else can use up
   * their bucket. Confirmation mail per recipient, across all accounts, refuses silently (no link,
   * the same 202): it keeps scripts from flooding someone else's mailbox, and a visible refusal
   * would tell a player that others had asked for that address.
   *
   * @param email checked against {@link EmailAddress}
   * @throws InvalidFieldsException if it is the account's address already
   * @throws TooManyRequestsException if the account's limit refuses
   * @throws AccountGoneException if the account was deleted, or got a new password, since this
   *     session logged in: the link must not outlive that password
   */
  public void sendConfirmation(AccountUser player, String email) {
    String account = player.getUsername().toLowerCase(Locale.ROOT);
    String recipient = email.toLowerCase(Locale.ROOT);
    limits.confirmationMail().take(account);
    Optional<String> token;
    try {
      // The account first, then its tokens (AccountTokens' lock order). A new password that
      // commits before this lock is seen here; one after it deletes this link.
      token =
          transactions.execute(status -> {
            LockedAccount locked =
                tokens
                    .lockAccount(player.id())
                    .filter(a -> a.username().equals(player.getUsername()))
                    .filter(a -> a.passwordVersion() == player.passwordVersion())
                    .orElseThrow(() -> new AccountGoneException(player.id()));
            if (email.equalsIgnoreCase(locked.email())) {
              throw new InvalidFieldsException(Map.of("email", "is already your email address"));
            }
            try {
              limits.confirmationRecipient().take(recipient);
            } catch (TooManyRequestsException e) {
              return Optional.<String>empty();
            }
            try {
              return Optional.of(tokens.create(player.id(), Purpose.CONFIRM_EMAIL, email));
            } catch (RuntimeException e) {
              limits.confirmationRecipient().giveBack(recipient);
              throw e;
            }
          });
    } catch (RuntimeException e) {
      limits.confirmationMail().giveBack(account);
      throw e;
    }
    // Refused by the recipient limit: answered as if sent.
    token.ifPresent(t -> mails.confirmEmail(email, player.getUsername(), t));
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
    // The account first, then its tokens (AccountTokens' lock order).
    long userId =
        tokens.ownerOf(token, Purpose.CONFIRM_EMAIL).orElseThrow(InvalidLinkException::new);
    LockedAccount before = tokens.lockAccount(userId).orElseThrow(InvalidLinkException::new);
    // Used, replaced or cancelled by another request meanwhile.
    Used used = tokens.use(token, Purpose.CONFIRM_EMAIL).orElseThrow(InvalidLinkException::new);
    try {
      jdbc.sql("UPDATE users SET email = :email WHERE id = :id")
          .param("email", used.email())
          .param("id", userId)
          .update();
    } catch (DuplicateKeyException e) {
      // Rolls back, so the token is back too: usable again once the address is free.
      throw new EmailTakenException();
    }
    tokens.delete(userId, Purpose.RESET_PASSWORD);
    return new Confirmed(before.username(), used.email(), before.email());
  }

  /**
   * Removes the confirmed address, and cancels a confirmation and a reset that are waiting. Also
   * how a player cancels an address waiting for confirmation that they don't want.
   *
   * @return the removed address, null if there was none
   * @throws AccountGoneException if the account was deleted meanwhile
   */
  @Transactional
  public String remove(AccountUser player) {
    // The account first, then its tokens (AccountTokens' lock order).
    LockedAccount account =
        tokens
            .lockAccount(player.id())
            .filter(locked -> locked.username().equals(player.getUsername()))
            .orElseThrow(() -> new AccountGoneException(player.id()));
    jdbc.sql("UPDATE users SET email = NULL WHERE id = :id").param("id", player.id()).update();
    tokens.delete(player.id(), Purpose.CONFIRM_EMAIL);
    tokens.delete(player.id(), Purpose.RESET_PASSWORD);
    return account.email();
  }
}
