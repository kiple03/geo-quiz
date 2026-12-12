package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.web.DatabaseErrors;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.session.SessionRepository;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Ends a session whose account no longer exists (ADR 0016), e.g. deleted from another session or by
 * hand in SQL, or whose account has a new password since it logged in (ADR 0017). Runs after logout
 * (which never needs the check) and before anything else that reads the login: if its account is
 * gone or its password changed, the session is removed and the request goes on as anonymous, so an
 * endpoint that needs a login answers 401. A login of any other kind than {@link AccountUser} is
 * ended the same way: it can't be checked.
 *
 * <p>If the session can't be read or the check fails, the request is answered rather than let
 * through unchecked, like {@code ApiExceptionHandler} would: 503 when the database is unreachable
 * or failed in a way worth retrying, 500 for anything else. Not a bean: Spring Boot would also
 * register it as a servlet filter outside security.
 */
class SessionAccountFilter extends OncePerRequestFilter {

  private static final Logger log = LoggerFactory.getLogger(SessionAccountFilter.class);

  private final SecurityContextHolderStrategy contextHolder =
      SecurityContextHolder.getContextHolderStrategy();
  private final AccountService accounts;
  private final SessionRepository<?> sessions;
  private final SecurityProblems problems;

  SessionAccountFilter(
      AccountService accounts, SessionRepository<?> sessions, SecurityProblems problems) {
    this.accounts = accounts;
    this.sessions = sessions;
    this.problems = problems;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    try {
      // Reads the session from the database, if the request has one (ADR 0033).
      Authentication login = contextHolder.getContext().getAuthentication();
      if (login != null && !isValid(login)) endSession(request);
    } catch (RuntimeException e) {
      if (DatabaseErrors.isUnavailable(e)) {
        log.error("Database unavailable", e);
        problems.unavailable(request, response);
      } else {
        log.error("Unexpected error", e);
        problems.serverError(request, response);
      }
      return;
    }
    chain.doFilter(request, response);
  }

  private boolean isValid(Authentication login) {
    return login.getPrincipal() instanceof AccountUser player && accounts.exists(player);
  }

  /**
   * Removes the session's row, and leaves the cookie alone. This request may have read the session
   * before another request of it logged in again, e.g. after changing the password: that one starts
   * a session of its own with a new id ({@code SessionLogin}), and {@code HttpSession.invalidate()}
   * here would take its cookie out of the browser. A cookie whose session is gone does no harm: it
   * counts as not logged in, and the next login replaces it.
   */
  private void endSession(HttpServletRequest request) {
    contextHolder.clearContext();
    HttpSession session = request.getSession(false);
    if (session != null) sessions.deleteById(session.getId());
  }
}
