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
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Ends a session whose account no longer exists (ADR 0016), e.g. deleted from another session or by
 * hand in SQL, or whose account has a new password since it logged in (ADR 0017). Runs after logout
 * (which never needs the check) and before anything else that reads the login: if its account is
 * gone or its password changed, the session is invalidated and the request goes on as anonymous, so
 * an endpoint that needs a login answers 401. A login of any other kind than {@link AccountUser} is
 * ended the same way: it can't be checked.
 *
 * <p>If the check fails, the request is answered rather than let through unchecked, like {@code
 * ApiExceptionHandler} would: 503 when the database is unreachable or failed in a way worth
 * retrying, 500 for anything else. Not a bean: Spring Boot would also register it as a servlet
 * filter outside security.
 */
class SessionAccountFilter extends OncePerRequestFilter {

  private static final Logger log = LoggerFactory.getLogger(SessionAccountFilter.class);

  private final SecurityContextHolderStrategy contextHolder =
      SecurityContextHolder.getContextHolderStrategy();
  private final AccountService accounts;
  private final SecurityProblems problems;

  SessionAccountFilter(AccountService accounts, SecurityProblems problems) {
    this.accounts = accounts;
    this.problems = problems;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    Authentication login = contextHolder.getContext().getAuthentication();
    if (login != null) {
      boolean valid;
      try {
        valid = login.getPrincipal() instanceof AccountUser player && accounts.exists(player);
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
      if (!valid) endSession(request, login);
    }
    chain.doFilter(request, response);
  }

  private void endSession(HttpServletRequest request, Authentication stale) {
    contextHolder.clearContext();
    HttpSession session = request.getSession(false);
    if (session == null) return;
    try {
      // This request read the session before another request of it logged in again, e.g. after
      // changing the password (the session id changes, the session doesn't). Ending it would log
      // that player out: only this request goes on as anonymous.
      if (holdsAnotherValidLogin(session, stale)) return;
      session.invalidate();
    } catch (IllegalStateException e) {
      // Another request of this session (e.g. one sent at the same time) ended it first.
    }
  }

  private boolean holdsAnotherValidLogin(HttpSession session, Authentication stale) {
    Object stored =
        session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
    return stored instanceof SecurityContext context
        && context.getAuthentication() instanceof Authentication current
        && current != stale
        && current.getPrincipal() instanceof AccountUser player
        && !(stale.getPrincipal() instanceof AccountUser old
            && old.id() == player.id()
            && old.passwordVersion() == player.passwordVersion())
        && accounts.exists(player);
  }
}
