package io.github.kiple03.geoquiz.city;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.city.CityRequests.CityBestsResponse;
import io.github.kiple03.geoquiz.city.CityRequests.SaveCityRoundRequest;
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
 * The player's bests in Find the city (ADR 0078). Reading and saving them need a login; counting a
 * finished round doesn't (SecurityConfig), and is rate limited by address.
 */
@RestController
class CityController {

  /** The game's id in the totals per day (ADR 0070): its page's in the frontend. */
  private static final String GAME = "find-the-city";

  private final CityService cities;
  private final RateLimits limits;
  private final DailyCounts counts;

  CityController(CityService cities, RateLimits limits, DailyCounts counts) {
    this.cities = cities;
    this.limits = limits;
    this.counts = counts;
  }

  @GetMapping("/cities/mine")
  CityBestsResponse mine(@AuthenticationPrincipal AccountUser user) {
    return new CityBestsResponse(cities.bests(user.id()));
  }

  /** Keeps a round if it is the player's best, and answers with all their bests. */
  @PostMapping("/cities/mine")
  CityBestsResponse save(
      @AuthenticationPrincipal AccountUser user, @Valid @RequestBody SaveCityRoundRequest body) {
    limits.savingRounds().take(user.getUsername().toLowerCase(Locale.ROOT));
    cities.save(user.id(), body);
    return new CityBestsResponse(cities.bests(user.id()));
  }

  /** Counts a finished round, also one with rules of the player's own: only that there was one. */
  @PostMapping("/cities/games")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void count(@AuthenticationPrincipal AccountUser user, HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    if (user == null) counts.loggedOutGame(GAME);
    else counts.loggedInGame(GAME);
  }
}
