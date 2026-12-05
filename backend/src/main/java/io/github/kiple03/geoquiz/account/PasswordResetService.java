package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountService.NewPassword;
import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import java.util.Locale;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Password reset by email (ADR 0017): a link to the account's confirmed address, then a new
 * password with it. Nothing a caller sees tells whether an account or an address exists.
 */
@Service
public class PasswordResetService {

  private final UserRepository users;
  private final AccountService accounts;
  private final AccountTokens tokens;
  private final AccountMails mails;
  private final RateLimits limits;

  PasswordResetService(
      UserRepository users,
      AccountService accounts,
      AccountTokens tokens,
      AccountMails mails,
      RateLimits limits) {
    this.users = users;
    this.accounts = accounts;
    this.tokens = tokens;
    this.mails = mails;
    this.limits = limits;
  }

  /** Sends a reset link if an account has this name and a confirmed address. */
  public void requestByUsername(String username) {
    send(users.findByUsernameIgnoreCase(username));
  }

  /** Sends a reset link if an account has this confirmed address. */
  public void requestByEmail(String email) {
    send(users.findByEmailIgnoreCase(email));
  }

  /**
   * Sends nothing, silently, when the account has no confirmed address or a mail limit refuses: a
   * visible refusal would tell that the account exists. The mail goes out in the background.
   */
  private void send(Optional<User> found) {
    if (found.isEmpty() || found.get().email() == null) return;
    User user = found.get();
    String account = user.username().toLowerCase(Locale.ROOT);
    String recipient = user.email().toLowerCase(Locale.ROOT);
    try {
      limits.mailAccount().take(account);
    } catch (TooManyRequestsException e) {
      return;
    }
    String token;
    try {
      limits.mailRecipient().take(recipient);
      try {
        token = tokens.create(user.id(), Purpose.RESET_PASSWORD, null);
      } catch (RuntimeException e) {
        limits.mailRecipient().giveBack(recipient);
        throw e;
      }
    } catch (TooManyRequestsException | DataIntegrityViolationException e) {
      // Refused, or the account was deleted since it was found: as if there were none.
      limits.mailAccount().giveBack(account);
      return;
    } catch (RuntimeException e) {
      limits.mailAccount().giveBack(account);
      throw e;
    }
    mails.passwordReset(user.email(), user.username(), token);
  }

  /**
   * Sets a new password with a reset link, and uses the link up. Every session of the account ends
   * (its password version goes up). Does not log in.
   *
   * @param password already checked against the account rules
   * @throws InvalidLinkException if the link is unknown, expired or used
   */
  @Transactional
  public NewPassword reset(String token, String password) {
    long userId =
        tokens.use(token, Purpose.RESET_PASSWORD).orElseThrow(InvalidLinkException::new).userId();
    // The token cascades with the account, so the account is there.
    return accounts.storeNewPassword(userId, null, password).orElseThrow(InvalidLinkException::new);
  }
}
