package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountService.Deletion;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.CompositeLogoutHandler;
import org.springframework.security.web.authentication.logout.CookieClearingLogoutHandler;
import org.springframework.security.web.authentication.logout.LogoutHandler;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.csrf.CsrfLogoutHandler;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The logged-in player's own account (ADR 0016). Needs a login (SecurityConfig). */
@RestController
class AccountController {

  private final AccountService accounts;
  private final RateLimits limits;
  private final LogoutHandler endSession;

  AccountController(
      AccountService accounts, RateLimits limits, CsrfTokenRepository csrfTokenRepository) {
    this.accounts = accounts;
    this.limits = limits;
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
}
