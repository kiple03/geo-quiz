package io.github.kiple03.geoquiz.auth;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.User;
import io.github.kiple03.geoquiz.auth.AuthRequests.LoginRequest;
import io.github.kiple03.geoquiz.auth.AuthRequests.RegisterRequest;
import io.github.kiple03.geoquiz.auth.AuthRequests.SessionResponse;
import io.github.kiple03.geoquiz.auth.AuthRequests.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

  AuthController(
      AccountService accounts,
      AuthenticationManager authenticationManager,
      SessionLogin sessionLogin) {
    this.accounts = accounts;
    this.authenticationManager = authenticationManager;
    this.sessionLogin = sessionLogin;
  }

  /**
   * Who is logged in, or {@code user: null}. Always 200, so anonymous visitors don't get a 401 on
   * every page load. Also sets the {@code XSRF-TOKEN} cookie the client needs for POSTs.
   */
  @GetMapping("/session")
  SessionResponse session(@AuthenticationPrincipal UserDetails user, CsrfToken csrfToken) {
    csrfToken.getToken(); // loads the deferred token, which writes its cookie
    return new SessionResponse(user == null ? null : new UserResponse(user.getUsername()));
  }

  /** Creates the account and logs it in. */
  @PostMapping("/auth/register")
  @ResponseStatus(HttpStatus.CREATED)
  UserResponse register(
      @Valid @RequestBody RegisterRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    User user = accounts.register(body.username(), body.password());
    UserDetails details = accounts.loadUserByUsername(user.username());
    sessionLogin.logIn(
        UsernamePasswordAuthenticationToken.authenticated(details, null, details.getAuthorities()),
        request,
        response);
    return new UserResponse(user.username());
  }

  /**
   * Logs in; the username ignores case. A wrong password and an unknown username both throw {@code
   * BadCredentialsException}, answered with the same 401 by {@code ApiExceptionHandler}.
   */
  @PostMapping("/auth/login")
  UserResponse login(
      @Valid @RequestBody LoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    Authentication authentication =
        authenticationManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
    sessionLogin.logIn(authentication, request, response);
    return new UserResponse(authentication.getName());
  }
}
