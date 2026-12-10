package io.github.kiple03.geoquiz.leaderboard;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService.Board;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Leaderboards (ADR 0014). Public: listed in SecurityConfig, no login needed, so rate limited by
 * client address (ADR 0015).
 */
@RestController
class LeaderboardController {

  private final LeaderboardService leaderboards;
  private final RateLimits limits;

  LeaderboardController(LeaderboardService leaderboards, RateLimits limits) {
    this.leaderboards = leaderboards;
    this.limits = limits;
  }

  /**
   * The board for a mode and answer method ({@code ?method=click}, required; ADR 0022), on the
   * whole world or on one region ({@code ?region=Europe}, a {@code Country.region} value), with or
   * without territories ({@code ?territories=false}, required; ADR 0027). A logged-in player
   * outside the top also gets their own entry.
   */
  @GetMapping("/leaderboards/{modeId}")
  Board board(
      @AuthenticationPrincipal AccountUser user,
      @PathVariable String modeId,
      @RequestParam(required = false) String method,
      @RequestParam(required = false) String region,
      @RequestParam(required = false) Boolean territories,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return leaderboards.board(modeId, method, region, territories, user == null ? null : user.id());
  }
}
