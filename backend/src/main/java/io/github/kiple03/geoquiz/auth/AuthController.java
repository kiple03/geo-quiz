package io.github.kiple03.geoquiz.auth;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.account.AdminProperties;
import io.github.kiple03.geoquiz.account.PasswordRules;
import io.github.kiple03.geoquiz.account.User;
import io.github.kiple03.geoquiz.account.UsernameRules;
import io.github.kiple03.geoquiz.account.UsernameTakenException;
import io.github.kiple03.geoquiz.auth.AuthRequests.LoginRequest;
import io.github.kiple03.geoquiz.auth.AuthRequests.RegisterRequest;
import io.github.kiple03.geoquiz.auth.AuthRequests.SessionResponse;
import io.github.kiple03.geoquiz.auth.AuthRequests.UserResponse;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The account endpoints (ADR 0011). Logout ({@code POST /api/auth/logout}) is Spring Security's
 * own, configured in {@code SecurityConfig}.
 */
@RestController
class AuthController {

  private final AccountService accounts;
  private final AuthenticationManager authenticationManager;
  private final SessionLogin sessionLogin;
  private final RateLimits limits;
  private final UsernameRules usernames;
  private final PasswordRules passwords;
  private final DailyCounts counts;
  private final AdminProperties admin;

  AuthController(
      AccountService accounts,
      AuthenticationManager authenticationManager,
      SessionLogin sessionLogin,
      RateLimits limits,
      UsernameRules usernames,
      PasswordRules passwords,
      DailyCounts counts,
      AdminProperties admin) {
    this.accounts = accounts;
    this.authenticationManager = authenticationManager;
    this.sessionLogin = sessionLogin;
    this.limits = limits;
    this.usernames = usernames;
    this.passwords = passwords;
    this.counts = counts;
    this.admin = admin;
  }

  private UserResponse userResponse(AccountUser user) {
    return new UserResponse(user.getUsername(), admin.isAdmin(user.id()));
  }

  /**
   * Who is logged in, or {@code user: null}. 200, so anonymous visitors don't get a 401 on every
   * page load; only a request with a login can get a 503, when the database can't be reached to
   * check that its account still exists ({@code SessionAccountFilter}, ADR 0016). Also sets the
   * {@code XSRF-TOKEN} cookie the client needs for POSTs.
   *
   * @param visit whether the site was just opened: counted, as a number per day (ADR 0070)
   */
  @GetMapping("/session")
  SessionResponse session(
      @AuthenticationPrincipal AccountUser user,
      CsrfToken csrfToken,
      @RequestParam(defaultValue = "false") boolean visit) {
    if (visit) counts.visit();
    csrfToken.getToken(); // loads the deferred token, which writes its cookie
    return new SessionResponse(user == null ? null : userResponse(user));
  }

  /**
   * Creates the account and logs it in. A name or password that nobody may have (ADR 0065) is a 400
   * like any invalid field, before the limits. Two rate limits by client address (ADR 0015): every
   * attempt, shared with login, so names can't be checked for being taken without limit; and
   * accounts created. A taken name is answered (409) before the second, so it is a 409 even when no
   * more accounts may be created; a registration that fails after taking that token gives it back.
   * An error that kept the server from answering (e.g. the database is down) is not an attempt and
   * gives the first token back too.
   */
  @PostMapping("/auth/register")
  @ResponseStatus(HttpStatus.CREATED)
  UserResponse register(
      @Valid @RequestBody RegisterRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    usernames.requireAllowed(body.username());
    passwords.requireUncommon(body.password(), "password");
    passwords.requireNotUsername(body.password(), body.username(), "password");
    ClientAddress address = ClientAddress.of(request);
    limits.authAddress().take(address);
    User user;
    try {
      if (accounts.isTaken(body.username())) throw new UsernameTakenException(body.username());
      limits.registration().take(address);
      try {
        user = accounts.register(body.username(), body.password());
      } catch (RuntimeException e) {
        limits.registration().giveBack(address);
        throw e;
      }
    } catch (RuntimeException e) {
      boolean answered =
          e instanceof UsernameTakenException || e instanceof TooManyRequestsException;
      if (!answered) limits.authAddress().giveBack(address);
      throw e;
    }
    AccountUser player = AccountUser.of(user);
    sessionLogin.logIn(
        UsernamePasswordAuthenticationToken.authenticated(player, null, player.getAuthorities()),
        request,
        response);
    return userResponse(player);
  }

  /**
   * Logs in; the username ignores case. A wrong password and an unknown username both throw {@code
   * BadCredentialsException}, answered with the same 401 by {@code ApiExceptionHandler}.
   *
   * <p>Two rate limits (ADR 0015), both checked before the password: every attempt by client
   * address, and failed attempts by username, known or not. A successful login, or one the server
   * couldn't check, is not a guess and gives the username's token back; one the server couldn't
   * check gives the address token back too.
   *
   * <p>A name outside the account rules is refused at once: no account can have it. This also keeps
   * the username's bucket in step with the database, whose case-insensitive match folds some
   * non-ASCII letters to ASCII ones (e.g. "İ" to "i"): without it, such spellings of one account's
   * name would each get a bucket of their own.
   */
  @PostMapping("/auth/login")
  UserResponse login(
      @Valid @RequestBody LoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    ClientAddress address = ClientAddress.of(request);
    limits.authAddress().take(address);
    if (!AuthRequests.isPossibleUsername(body.username())) {
      throw new BadCredentialsException("Not a possible username");
    }
    String account = body.username().toLowerCase(Locale.ROOT);
    try {
      limits.loginAccount().take(account);
    } catch (TooManyRequestsException e) {
      // Checked no password: a locked-out owner's retries don't use up their address's budget.
      limits.authAddress().giveBack(address);
      throw e;
    }
    Authentication authentication;
    try {
      authentication =
          authenticationManager.authenticate(
              UsernamePasswordAuthenticationToken.unauthenticated(
                  body.username(), body.password()));
    } catch (RuntimeException e) {
      // Only wrong credentials are a guess, not an error that kept the server from checking them.
      boolean wrongCredentials =
          e instanceof AuthenticationException && !(e instanceof AuthenticationServiceException);
      if (!wrongCredentials) {
        limits.loginAccount().giveBack(account);
        limits.authAddress().giveBack(address);
      }
      throw e;
    }
    limits.loginAccount().giveBack(account);
    sessionLogin.logIn(authentication, request, response);
    return userResponse((AccountUser) authentication.getPrincipal());
  }
}
