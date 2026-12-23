package io.github.kiple03.geoquiz.player;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.player.PlayerService.PlayerPage;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Players' pages (ADR 0060). Public: listed in SecurityConfig, no login needed, so rate limited by
 * client address (ADR 0015).
 */
@RestController
class PlayerController {

  private final PlayerService players;
  private final RateLimits limits;

  PlayerController(PlayerService players, RateLimits limits) {
    this.players = players;
    this.limits = limits;
  }

  /**
   * A player's page, by username (ignoring case). 404 if there is no such player or they are
   * hidden, with the same words, so the answer never tells that a hidden player exists.
   */
  @GetMapping("/players/{username}")
  ResponseEntity<?> page(
      @AuthenticationPrincipal AccountUser viewer,
      @PathVariable String username,
      HttpServletRequest request) {
    limits.players().take(ClientAddress.of(request));
    PlayerPage page = players.page(username, viewer == null ? null : viewer.id()).orElse(null);
    if (page != null) return ResponseEntity.ok(page);
    return ResponseEntity.of(
            ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "There is no such player."))
        .build();
  }
}
