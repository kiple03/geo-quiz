package io.github.kiple03.geoquiz.stats;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.account.AdminProperties;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.stats.StatisticsService.Statistics;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * The admin's statistics page (ADR 0071). Needs a login (SecurityConfig), and that of {@link
 * AdminProperties}: anyone else gets the answer of an address that doesn't exist.
 */
@RestController
class StatisticsController {

  private final StatisticsService statistics;
  private final AdminProperties admin;
  private final RateLimits limits;

  StatisticsController(StatisticsService statistics, AdminProperties admin, RateLimits limits) {
    this.statistics = statistics;
    this.admin = admin;
    this.limits = limits;
  }

  @GetMapping("/statistics")
  Statistics read(@AuthenticationPrincipal AccountUser user, HttpServletRequest request)
      throws NoResourceFoundException {
    if (!admin.isAdmin(user.id())) {
      String path = request.getRequestURI();
      throw new NoResourceFoundException(HttpMethod.GET, path, path.substring(1));
    }
    limits.statistics().take(user.getUsername().toLowerCase(Locale.ROOT));
    return statistics.read();
  }
}
