package io.github.kiple03.geoquiz.leaderboard;

import io.github.kiple03.geoquiz.leaderboard.LeaderboardService.Board;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Leaderboards (ADR 0014). Public: listed in SecurityConfig, no login needed. */
@RestController
class LeaderboardController {

  private final LeaderboardService leaderboards;

  LeaderboardController(LeaderboardService leaderboards) {
    this.leaderboards = leaderboards;
  }

  /**
   * The board for a mode, on the whole world or on one region ({@code ?region=Europe}, a {@code
   * Country.region} value). A logged-in player outside the top also gets their own entry.
   */
  @GetMapping("/leaderboards/{modeId}")
  Board board(
      @AuthenticationPrincipal UserDetails user,
      @PathVariable String modeId,
      @RequestParam(required = false) String region) {
    return leaderboards.board(modeId, region, user == null ? null : user.getUsername());
  }
}
