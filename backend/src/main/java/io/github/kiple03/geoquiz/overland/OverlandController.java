package io.github.kiple03.geoquiz.overland;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.overland.OverlandRequests.JourneyBestsResponse;
import io.github.kiple03.geoquiz.overland.OverlandRequests.SaveJourneyRequest;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The player's bests in Overland (ADR 0080). Reading and saving them need a login; counting a
 * finished journey doesn't (SecurityConfig), and is rate limited by address.
 */
@RestController
class OverlandController {

  /** The game's id in the totals per day (ADR 0070): its page's in the frontend. */
  private static final String GAME = "overland";

  private final OverlandService overland;
  private final RateLimits limits;
  private final DailyCounts counts;

  OverlandController(OverlandService overland, RateLimits limits, DailyCounts counts) {
    this.overland = overland;
    this.limits = limits;
    this.counts = counts;
  }

  @GetMapping("/overland/mine")
  JourneyBestsResponse mine(@AuthenticationPrincipal AccountUser user) {
    return new JourneyBestsResponse(overland.bests(user.id()));
  }

  /** Keeps a journey if it is the player's best, and answers with all their bests. */
  @PostMapping("/overland/mine")
  JourneyBestsResponse save(
      @AuthenticationPrincipal AccountUser user, @Valid @RequestBody SaveJourneyRequest body) {
    limits.savingRounds().take(user.getUsername().toLowerCase(Locale.ROOT));
    overland.save(user.id(), body);
    return new JourneyBestsResponse(overland.bests(user.id()));
  }

  /** Counts a journey that is over, also one given up: only that there was one. */
  @PostMapping("/overland/games")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void count(@AuthenticationPrincipal AccountUser user, HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    if (user == null) counts.loggedOutGame(GAME);
    else counts.loggedInGame(GAME);
  }
}
