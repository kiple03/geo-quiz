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
   * Sends nothing, silently, when the account has no confirmed address or the reset mail limit
   * refuses: a visible refusal would tell that the account exists. One limit per account is enough:
   * a confirmed address belongs to one account. It is its own, not shared with confirmation mail,
   * whose refusals the account screen shows. The mail goes out in the background.
   */
  private void send(Optional<User> found) {
    if (found.isEmpty() || found.get().email() == null) return;
    User user = found.get();
    String account = user.username().toLowerCase(Locale.ROOT);
    try {
      limits.resetMail().take(account);
    } catch (TooManyRequestsException e) {
      return;
    }
    String token;
    try {
      token = tokens.create(user.id(), Purpose.RESET_PASSWORD, null);
    } catch (DataIntegrityViolationException e) {
      // The account was deleted since it was found: as if there were none.
      limits.resetMail().giveBack(account);
      return;
    } catch (RuntimeException e) {
      limits.resetMail().giveBack(account);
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
    // The account first, then its tokens (AccountTokens' lock order).
    long userId =
        tokens.ownerOf(token, Purpose.RESET_PASSWORD).orElseThrow(InvalidLinkException::new);
    if (tokens.lockAccount(userId).isEmpty()) throw new InvalidLinkException();
    // Used by another request meanwhile: only one of them gets it.
    if (tokens.use(token, Purpose.RESET_PASSWORD).isEmpty()) throw new InvalidLinkException();
    return accounts
        .storeNewPassword(userId, null, null, password)
        .orElseThrow(InvalidLinkException::new);
  }
}
