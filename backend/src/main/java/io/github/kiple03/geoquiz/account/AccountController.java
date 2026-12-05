package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountService.AccountView;
import io.github.kiple03.geoquiz.account.AccountService.Deletion;
import io.github.kiple03.geoquiz.account.AccountService.NewPassword;
import io.github.kiple03.geoquiz.account.AccountService.PasswordCheck;
import io.github.kiple03.geoquiz.auth.MaxUtf8Bytes;
import io.github.kiple03.geoquiz.auth.SessionLogin;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.CompositeLogoutHandler;
import org.springframework.security.web.authentication.logout.CookieClearingLogoutHandler;
import org.springframework.security.web.authentication.logout.LogoutHandler;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.csrf.CsrfLogoutHandler;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The logged-in player's own account: deleting it (ADR 0016), its email address and its password
 * (ADR 0017). Needs a login (SecurityConfig). Every change asks for the password again: an open
 * session alone is not proof of the owner.
 */
@RestController
class AccountController {

  private final AccountService accounts;
  private final EmailService emails;
  private final AccountMails mails;
  private final RateLimits limits;
  private final SessionLogin sessionLogin;
  private final LogoutHandler endSession;

  AccountController(
      AccountService accounts,
      EmailService emails,
      AccountMails mails,
      RateLimits limits,
      SessionLogin sessionLogin,
      CsrfTokenRepository csrfTokenRepository) {
    this.accounts = accounts;
    this.emails = emails;
    this.mails = mails;
    this.limits = limits;
    this.sessionLogin = sessionLogin;
    // What logging out does (SecurityConfig): the session, its cookie and the CSRF token go.
    // The session may already be ended by another request of it (e.g. sent at the same time,
    // after the delete committed); the cookies are cleared either way.
    SecurityContextLogoutHandler context = new SecurityContextLogoutHandler();
    this.endSession =
        new CompositeLogoutHandler(
            new CookieClearingLogoutHandler("JSESSIONID"),
            new CsrfLogoutHandler(csrfTokenRepository),
            (request, response, login) -> {
              try {
                context.logout(request, response, login);
              } catch (IllegalStateException e) {
                // Already invalidated: what we wanted.
              }
            });
  }

  /** {@code email}: the confirmed address; {@code pendingEmail}: one waiting for its link. */
  @GetMapping("/account")
  AccountView account(@AuthenticationPrincipal AccountUser player) {
    return accounts.view(player);
  }

  /**
   * The password is asked again; the message is shown after the field's label ("Password is
   * wrong."). The size cap keeps huge inputs away from the password hashing, as at login.
   */
  record DeleteAccountRequest(
      @NotEmpty(message = "is required") @Size(max = 1000, message = "is wrong") String password) {}

  /**
   * Deletes the account with its rounds, and ends this session like a logout: 204. The account's
   * other sessions end on their next request ({@code SessionAccountFilter}). An account deleted
   * meanwhile (e.g. from another session) is answered the same, since it is gone either way.
   *
   * <p>A wrong password is a field error (400), not a 401: the session is still fine. It counts as
   * a failed login of the account (ADR 0015), so this can't be used to guess passwords past that
   * limit; a right password, or one the server couldn't check, gives the token back.
   */
  @PostMapping("/account/delete")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(
      @AuthenticationPrincipal AccountUser player,
      @Valid @RequestBody DeleteAccountRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    String account = player.getUsername().toLowerCase(Locale.ROOT);
    limits.loginAccount().take(account);
    Deletion result;
    try {
      result = accounts.delete(player, body.password());
    } catch (RuntimeException e) {
      limits.loginAccount().giveBack(account);
      throw e;
    }
    if (result == Deletion.WRONG_PASSWORD) {
      throw new InvalidFieldsException(Map.of("password", "is wrong"));
    }
    limits.loginAccount().giveBack(account);
    endSession.logout(request, response, SecurityContextHolder.getContext().getAuthentication());
  }

  /** {@code email} null removes the address. */
  record EmailRequest(
      @Size(max = EmailAddress.MAX_LENGTH, message = "is too long")
          @Pattern(regexp = EmailAddress.PATTERN, message = "is not an email address")
          String email,
      @NotEmpty(message = "is required") @Size(max = 1000, message = "is wrong") String password) {}

  /**
   * Sends a confirmation link to a new address (202), or removes the address at once (204, {@code
   * email} null). Removing it tells the old address. Mail limits (ADR 0017) answer 429.
   */
  @PostMapping("/account/email")
  ResponseEntity<Void> email(
      @AuthenticationPrincipal AccountUser player, @Valid @RequestBody EmailRequest body) {
    requirePassword(player, body.password(), "password");
    if (body.email() == null) {
      String removed = emails.remove(player);
      if (removed != null) mails.emailChanged(removed, player.getUsername(), null);
      return ResponseEntity.noContent().build();
    }
    emails.sendConfirmation(player, body.email());
    return ResponseEntity.accepted().build();
  }

  /** The new password follows the registration rules (ADR 0011). */
  record PasswordRequest(
      @NotEmpty(message = "is required") @Size(max = 1000, message = "is wrong")
          String currentPassword,
      @NotNull(message = "is required")
          @Size(min = 8, message = "must be at least 8 characters long")
          @MaxUtf8Bytes(72)
          String newPassword) {}

  /**
   * Changes the password: 204. Every other session of the account ends on its next request; this
   * one stays logged in, with a new session id and CSRF token. The confirmed address gets a notice.
   */
  @PostMapping("/account/password")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void password(
      @AuthenticationPrincipal AccountUser player,
      @Valid @RequestBody PasswordRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    requirePassword(player, body.currentPassword(), "currentPassword");
    NewPassword changed = accounts.changePassword(player, body.newPassword());
    AccountUser updated = changed.player();
    sessionLogin.logIn(
        UsernamePasswordAuthenticationToken.authenticated(updated, null, updated.getAuthorities()),
        request,
        response);
    if (changed.email() != null) mails.passwordChanged(changed.email(), changed.username());
  }

  /**
   * Checks the player's password before a change. A wrong one is a 400 on {@code field} and counts
   * as a failed login of the account (ADR 0015), like deleting; a right one, or one the server
   * couldn't check, gives the token back.
   *
   * @throws AccountGoneException if the account was deleted meanwhile
   */
  private void requirePassword(AccountUser player, String password, String field) {
    String account = player.getUsername().toLowerCase(Locale.ROOT);
    limits.loginAccount().take(account);
    PasswordCheck check;
    try {
      check = accounts.checkPassword(player, password);
    } catch (RuntimeException e) {
      limits.loginAccount().giveBack(account);
      throw e;
    }
    if (check == PasswordCheck.WRONG) throw new InvalidFieldsException(Map.of(field, "is wrong"));
    limits.loginAccount().giveBack(account);
    if (check == PasswordCheck.GONE) throw new AccountGoneException(player.id());
  }
}
