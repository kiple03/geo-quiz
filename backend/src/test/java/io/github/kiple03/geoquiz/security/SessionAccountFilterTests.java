package io.github.kiple03.geoquiz.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.account.User;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.session.SessionRepository;
import org.springframework.transaction.CannotCreateTransactionException;
import tools.jackson.databind.json.JsonMapper;

/**
 * The cases of {@link SessionAccountFilter} that can't be caused over HTTP: the database down, and
 * a login that isn't an {@link AccountUser} (ADR 0016). The rest is in {@code AccountApiTests}.
 */
class SessionAccountFilterTests {

  private final AccountService accounts = mock(AccountService.class);
  private final SessionRepository<?> sessions = mock(SessionRepository.class);
  private final SessionAccountFilter filter =
      new SessionAccountFilter(
          accounts, sessions, new SecurityProblems(JsonMapper.builder().build()));
  private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/x");
  private final MockHttpServletResponse response = new MockHttpServletResponse();
  private final MockFilterChain chain = new MockFilterChain();
  private final MockHttpSession session = new MockHttpSession();

  @AfterEach
  void clearLogin() {
    SecurityContextHolder.clearContext();
  }

  private void logIn(Object principal) {
    request.setSession(session);
    SecurityContextHolder.getContext()
        .setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of()));
  }

  private static AccountUser ann() {
    return AccountUser.of(new User(7L, "Ann", "x", Instant.now(), null, 0));
  }

  @Test
  void anExistingAccountKeepsItsSession() throws Exception {
    logIn(ann());
    when(accounts.exists(any())).thenReturn(true);

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNotNull();
    assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
    verifyNoInteractions(sessions);
  }

  @Test
  void aLoginOfAnotherKindEndsTheSession() throws Exception {
    logIn("Ann");

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNotNull();
    assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    verify(sessions).deleteById(session.getId());
  }

  @Test
  void anUnreachableDatabaseIsA503NotAnUncheckedLogin() throws Exception {
    logIn(ann());
    when(accounts.exists(any())).thenThrow(new CannotGetJdbcConnectionException("db down"));

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNull();
    assertThat(response.getStatus()).isEqualTo(503);
    assertThat(response.getContentType()).isEqualTo("application/problem+json");
  }

  @Test
  void aTransactionThatCannotStartIsA503() throws Exception {
    logIn(ann());
    when(accounts.exists(any())).thenThrow(new CannotCreateTransactionException("no connection"));

    filter.doFilter(request, response, chain);

    assertThat(response.getStatus()).isEqualTo(503);
  }

  @Test
  void anotherDatabaseErrorIsA500() throws Exception {
    logIn(ann());
    when(accounts.exists(any())).thenThrow(new BadSqlGrammarException("x", "SELECT", null));

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNull();
    assertThat(response.getStatus()).isEqualTo(500);
  }

  @Test
  void aSessionThatCannotBeReadIsA503() throws Exception {
    SecurityContextHolder.getContextHolderStrategy()
        .setDeferredContext(() -> {
          throw new CannotGetJdbcConnectionException("db down");
        });

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNull();
    assertThat(response.getStatus()).isEqualTo(503);
  }

  /**
   * Only the row goes, not the cookie: this request may have read the session before another one of
   * it changed the password and got a session of its own, whose cookie the browser now has.
   */
  @Test
  void aStaleSessionIsRemovedWithoutTouchingTheCookie() throws Exception {
    logIn(ann());
    when(accounts.exists(any())).thenReturn(false);

    filter.doFilter(request, response, chain);

    assertThat(chain.getRequest()).isNotNull();
    assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    verify(sessions).deleteById(session.getId());
    assertThat(session.isInvalid()).isFalse();
    assertThat(response.getCookies()).isEmpty();
  }
}
