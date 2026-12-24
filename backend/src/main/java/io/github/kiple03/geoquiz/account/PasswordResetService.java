package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountService.NewPassword;
import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;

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
  private final TransactionOperations transactions;
  private final PasswordRules passwords;
  private final BackgroundWork background;

  PasswordResetService(
      UserRepository users,
      AccountService accounts,
      AccountTokens tokens,
      AccountMails mails,
      RateLimits limits,
      TransactionOperations transactions,
      PasswordRules passwords,
      BackgroundWork background) {
    this.users = users;
    this.accounts = accounts;
    this.tokens = tokens;
    this.mails = mails;
    this.limits = limits;
    this.transactions = transactions;
    this.passwords = passwords;
    this.background = background;
  }

  /** Sends a reset link if an account has this name and a confirmed address. */
  public void requestByUsername(String username, ClientAddress requester) {
    users
        .findByUsernameIgnoreCase(username)
        .ifPresent(user -> background.run(() -> send(user, requester)));
  }

  /** Sends a reset link if an account has this confirmed address. */
  public void requestByEmail(String email, ClientAddress requester) {
    users
        .findByEmailIgnoreCase(email)
        .ifPresent(user -> background.run(() -> send(user, requester)));
  }

  /**
   * Sends nothing, silently, when the account has no confirmed address or a reset mail limit
   * refuses: a visible refusal would tell that the account exists. These limits are their own, not
   * shared with confirmation mail, whose refusals the account screen shows. Runs in the background
   * (ADR 0065): the request only looks the account up, so it answers as fast whether there is one
   * or not.
   *
   * <p>Two limits (ADR 0017): one per requester and account, so whoever asks for resets of someone
   * else's account (usernames are public) uses up only their own bucket, not the owner's; and a
   * looser one per account, so many requesters together can't flood the mailbox. A confirmed
   * address belongs to one account, so that also caps the reset mail one mailbox gets.
   */
  private void send(User user, ClientAddress requester) {
    if (user.email() == null) return;
    String account = user.username().toLowerCase(Locale.ROOT);
    String requesterKey = requester.host() + " " + account;
    try {
      limits.resetMail().take(requesterKey);
    } catch (TooManyRequestsException e) {
      return;
    }
    Optional<Issued> issued;
    try {
      try {
        limits.resetMailAccount().take(account);
      } catch (TooManyRequestsException e) {
        limits.resetMail().giveBack(requesterKey);
        return;
      }
      // The account first, then its tokens (AccountTokens' lock order). The address is read from
      // the locked row: one removed or replaced meanwhile gets no link.
      issued =
          transactions.execute(status ->
              tokens
                  .lockAccount(user.id())
                  .filter(locked -> locked.email() != null)
                  .map(locked ->
                      new Issued(
                          locked.username(),
                          locked.email(),
                          tokens.create(user.id(), Purpose.RESET_PASSWORD, null))));
    } catch (RuntimeException e) {
      limits.resetMailAccount().giveBack(account);
      limits.resetMail().giveBack(requesterKey);
      throw e;
    }
    if (issued.isEmpty()) {
      // Deleted, or its address removed, since it was found: as if there were none.
      limits.resetMailAccount().giveBack(account);
      limits.resetMail().giveBack(requesterKey);
      return;
    }
    mails.passwordReset(issued.get().email(), issued.get().username(), issued.get().token());
  }

  private record Issued(String username, String email, String token) {}

  /**
   * Sets a new password with a reset link, and uses the link up. Every session of the account ends
   * (its password version goes up), and its other reset links go. Does not log in.
   *
   * @param password already checked against the account rules
   * @throws InvalidLinkException if the link is unknown, expired or used
   * @throws InvalidFieldsException if the password is the account's username (ADR 0065); the link
   *     can still be used
   */
  public NewPassword reset(String token, String password) {
    // A bad link costs no hashing; a link used meanwhile is caught under the lock below.
    long userId =
        tokens.ownerOf(token, Purpose.RESET_PASSWORD).orElseThrow(InvalidLinkException::new);
    User owner = users.findById(userId).orElseThrow(InvalidLinkException::new);
    passwords.requireNotUsername(password, owner.username(), "password");
    // Hashed before the transaction: the row lock and the connection aren't held for it.
    String hash = accounts.encode(password);
    return transactions.execute(status -> {
      // The account first, then its tokens (AccountTokens' lock order).
      if (tokens.lockAccount(userId).isEmpty()) throw new InvalidLinkException();
      // Used by another request meanwhile: only one of them gets it.
      if (tokens.use(token, Purpose.RESET_PASSWORD).isEmpty()) {
        throw new InvalidLinkException();
      }
      return accounts
          .storeNewPassword(userId, null, null, hash)
          .orElseThrow(InvalidLinkException::new);
    });
  }
}
