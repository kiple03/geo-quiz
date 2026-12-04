package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AccountUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Ends a session whose account no longer exists (ADR 0016), e.g. deleted from another session or by
 * hand in SQL. Runs right after the session's login is read: if its account is gone, the session is
 * invalidated and the request goes on as anonymous, so an endpoint that needs a login answers 401.
 * A login of any other kind than {@link AccountUser} is ended the same way: it can't be checked.
 *
 * <p>If the database can't be reached, the request is answered with 503 rather than let through
 * unchecked. Not a bean: Spring Boot would also register it as a servlet filter outside security.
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
      } catch (DataAccessException e) {
        log.error("Database unavailable", e);
        problems.unavailable(request, response);
        return;
      }
      if (!valid) endSession(request);
    }
    chain.doFilter(request, response);
  }

  private void endSession(HttpServletRequest request) {
    contextHolder.clearContext();
    HttpSession session = request.getSession(false);
    if (session != null) session.invalidate();
  }
}
