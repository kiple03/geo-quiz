package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.annotation.Order;
import org.springframework.session.web.http.SessionRepositoryFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * One roomy limit on every API request by client address (ADR 0053), on top of the limits of single
 * endpoints. Before every other filter of ours, Spring Session's too, so a refused request costs no
 * database work. Health checks don't count: Caddy and Docker ask all the time. The voyage's
 * pictures have a limit of their own (ADR 0068).
 */
@Component
@Order(SessionRepositoryFilter.DEFAULT_ORDER - 2)
class RequestLimitFilter extends OncePerRequestFilter {

  private static final String HEALTH = "/api/health";
  private static final String VOYAGE_PICTURES = "/api/voyage/pictures/";

  private final RateLimits limits;
  private final SecurityProblems problems;

  RequestLimitFilter(RateLimits limits, SecurityProblems problems) {
    this.limits = limits;
    this.problems = problems;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    String path = request.getRequestURI();
    return path.equals(HEALTH) || path.startsWith(HEALTH + "/");
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    try {
      boolean picture = request.getRequestURI().startsWith(VOYAGE_PICTURES);
      (picture ? limits.voyagePictures() : limits.requests()).take(ClientAddress.of(request));
    } catch (TooManyRequestsException e) {
      // Spring Security, which sets these on every other answer, hasn't run yet.
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "no-store");
      problems.tooManyRequests(request, response, e);
      return;
    }
    chain.doFilter(request, response);
  }
}
