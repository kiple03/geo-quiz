package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.web.DatabaseErrors;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.session.web.http.SessionRepositoryFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Answers 503 when the database that holds the sessions can't be reached (ADR 0033). Sessions are
 * read and written by filters, outside what {@code ApiExceptionHandler} sees, so this one goes
 * round all of them, Spring Session's first. Other errors go on to the server's own error answer.
 */
@Component
@Order(SessionRepositoryFilter.DEFAULT_ORDER - 1)
class DatabaseDownFilter extends OncePerRequestFilter {

  private static final Logger log = LoggerFactory.getLogger(DatabaseDownFilter.class);

  private final SecurityProblems problems;

  DatabaseDownFilter(SecurityProblems problems) {
    this.problems = problems;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    try {
      chain.doFilter(request, response);
    } catch (RuntimeException | ServletException e) {
      if (response.isCommitted() || !causedByDatabase(e)) throw e;
      log.error("Database unavailable", e);
      // Everything the failed answer had goes, also a cookie for a session that wasn't saved;
      // so the security headers of every other answer are set again.
      response.reset();
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "no-store");
      problems.unavailable(request, response);
    }
  }

  private static boolean causedByDatabase(Throwable e) {
    for (Throwable cause = e; cause != null; cause = cause.getCause()) {
      if (DatabaseErrors.isUnavailable(cause)) return true;
    }
    return false;
  }
}
