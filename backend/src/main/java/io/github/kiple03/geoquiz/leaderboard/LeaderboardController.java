package io.github.kiple03.geoquiz.leaderboard;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService.Board;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService.Boards;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService.Ranks;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.stats.DailyCounts;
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
  private final DailyCounts counts;

  LeaderboardController(LeaderboardService leaderboards, RateLimits limits, DailyCounts counts) {
    this.leaderboards = leaderboards;
    this.limits = limits;
    this.counts = counts;
  }

  /**
   * The first page (ADR 0046, 0063): each world board somebody is on, with its top three and the
   * logged-in player's own entry. Shares the boards' rate limit.
   */
  @GetMapping("/leaderboards")
  Boards boards(@AuthenticationPrincipal AccountUser user, HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return leaderboards.worldBoards(user == null ? null : user.id());
  }

  /**
   * The board for a mode and answer method ({@code ?method=click}, required; ADR 0022), on the
   * whole world or on one region ({@code ?region=Europe}, a {@code Country.region} value). Only
   * rounds without territories are on a board (ADR 0046). A logged-in player outside the top also
   * gets their own entry.
   */
  @GetMapping("/leaderboards/{modeId}")
  Board board(
      @AuthenticationPrincipal AccountUser user,
      @PathVariable String modeId,
      @RequestParam(required = false) String method,
      @RequestParam(required = false) String region,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return leaderboards.board(modeId, method, region, user == null ? null : user.id());
  }

  /**
   * The logged-in player's rank on every board of a mode and answer method ({@code ?method=click}):
   * the whole world and each region they are on (ADR 0063). Needs a login. Shares the boards' rate
   * limit.
   */
  @GetMapping("/leaderboards/{modeId}/mine")
  Ranks ranks(
      @AuthenticationPrincipal AccountUser user,
      @PathVariable String modeId,
      @RequestParam(required = false) String method,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return leaderboards.ranksOf(modeId, method, user.id());
  }

  /**
   * The place a round would have.
   *
   * @param rank null when the round is too fast to be ranked
   */
  record WouldBe(Integer rank) {}

  /**
   * Where a round that isn't saved would rank on a board (ADR 0040), for logged-out players: {@code
   * ?score=9&durationMs=23415} with the board's own parameters. Saves nothing. Shares the boards'
   * rate limit, as it costs the same query. Counts the game (ADR 0070).
   */
  @GetMapping("/leaderboards/{modeId}/place")
  WouldBe place(
      @AuthenticationPrincipal AccountUser user,
      @PathVariable String modeId,
      @RequestParam(required = false) String method,
      @RequestParam(required = false) String region,
      @RequestParam(required = false) Integer score,
      @RequestParam(required = false) Long durationMs,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    Integer rank = leaderboards.rankFor(modeId, method, region, score, durationMs);
    if (user == null) counts.loggedOutGame(modeId);
    return new WouldBe(rank);
  }
}
