package io.github.kiple03.geoquiz.auth;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AdminProperties;
import io.github.kiple03.geoquiz.account.PasswordRules;
import io.github.kiple03.geoquiz.account.UsernameRules;
import io.github.kiple03.geoquiz.account.UsernameTakenException;
import io.github.kiple03.geoquiz.auth.AuthRequests.LoginRequest;
import io.github.kiple03.geoquiz.auth.AuthRequests.RegisterRequest;
import io.github.kiple03.geoquiz.ratelimit.AddressLimit;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimit;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import java.time.Duration;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.core.AuthenticationException;

/**
 * Which failed logins and registrations count against their limits (ADR 0015), in the cases that
 * can't be caused over HTTP (server errors, races), so the controller is called directly.
 */
class AuthRateLimitTests {

  private final AuthenticationManager authenticationManager = mock(AuthenticationManager.class);
  private final AccountService accounts = mock(AccountService.class);
  private final RateLimits limits = mock(RateLimits.class);
  private final RateLimit loginAccount = mock(RateLimit.class);
  private final AddressLimit authAddress = mock(AddressLimit.class);
  private final AddressLimit registration = mock(AddressLimit.class);

  /** Where MockHttpServletRequest comes from. */
  private final ClientAddress local = new ClientAddress("127.0.0.1", null);

  private final AuthController controller =
      new AuthController(
          accounts,
          authenticationManager,
          mock(SessionLogin.class),
          limits,
          new UsernameRules(),
          new PasswordRules(),
          mock(DailyCounts.class),
          new AdminProperties(null));

  @BeforeEach
  void limits() {
    when(limits.authAddress()).thenReturn(authAddress);
    when(limits.registration()).thenReturn(registration);
    when(limits.loginAccount()).thenReturn(loginAccount);
  }

  private void logInAs(String username, RuntimeException failure) {
    when(authenticationManager.authenticate(any())).thenThrow(failure);
    assertThatThrownBy(() ->
            controller.login(
                new LoginRequest(username, "secret12"),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
        .isSameAs(failure);
  }

  @Test
  void wrongCredentialsKeepTheToken() {
    logInAs("Ann", new BadCredentialsException("wrong"));

    verify(loginAccount).take("ann");
    verify(loginAccount, never()).giveBack(anyString());
    verify(authAddress).take(local);
    verify(authAddress, never()).giveBack(any());
  }

  static Stream<RuntimeException> serverErrors() {
    return Stream.of(
        // What Spring Security throws when loading the user fails, e.g. the database is down.
        new InternalAuthenticationServiceException("db down"),
        // Not wrapped by Spring, e.g. a stored hash no password encoder knows.
        new IllegalArgumentException("no encoder for this id"));
  }

  @ParameterizedTest
  @MethodSource("serverErrors")
  void aLoginTheServerCouldNotCheckGivesBothTokensBack(RuntimeException error) {
    logInAs("Ann", error);

    verify(loginAccount).take("ann");
    verify(loginAccount).giveBack("ann");
    verify(authAddress).giveBack(local);
  }

  @Test
  void aNameNoAccountCanHaveTakesNoAccountToken() {
    assertThatThrownBy(() ->
            controller.login(
                new LoginRequest("kİple03", "secret12"),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
        .isInstanceOf(AuthenticationException.class);

    verify(loginAccount, never()).take(anyString());
    verify(authenticationManager, never()).authenticate(any());
  }

  @Test
  void aLoginRefusedByTheAccountLimitGivesTheAddressTokenBack() {
    TooManyRequestsException locked = new TooManyRequestsException(Duration.ofMinutes(6));
    doThrow(locked).when(loginAccount).take("ann");

    assertThatThrownBy(() ->
            controller.login(
                new LoginRequest("Ann", "secret12"),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
        .isSameAs(locked);

    verify(authAddress).giveBack(local);
    verify(authenticationManager, never()).authenticate(any());
  }

  @Test
  void aRegistrationThatFailsAfterTakingItsTokenGivesItBack() {
    // Free when checked, taken by the time it is saved: two registrations of one name at once.
    when(accounts.isTaken("ann")).thenReturn(false);
    UsernameTakenException race = new UsernameTakenException("ann");
    when(accounts.register("ann", "secret12")).thenThrow(race);

    assertThatThrownBy(() ->
            controller.register(
                new RegisterRequest("ann", "secret12"),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
        .isSameAs(race);

    verify(registration).take(local);
    verify(registration).giveBack(local);
    // A taken name is an attempt, like any other.
    verify(authAddress, never()).giveBack(any());
  }

  private void register(RuntimeException failure) {
    assertThatThrownBy(() ->
            controller.register(
                new RegisterRequest("ann", "secret12"),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
        .isSameAs(failure);
  }

  @Test
  void aRegistrationTheServerCouldNotSaveGivesBothTokensBack() {
    RuntimeException down = new CannotGetJdbcConnectionException("db down");
    when(accounts.register("ann", "secret12")).thenThrow(down);

    register(down);

    verify(registration).giveBack(local);
    verify(authAddress).giveBack(local);
  }

  @Test
  void aRegistrationTheServerCouldNotCheckGivesTheAddressTokenBack() {
    RuntimeException down = new CannotGetJdbcConnectionException("db down");
    when(accounts.isTaken("ann")).thenThrow(down);

    register(down);

    verify(authAddress).giveBack(local);
    verify(registration, never()).take(any());
  }
}
