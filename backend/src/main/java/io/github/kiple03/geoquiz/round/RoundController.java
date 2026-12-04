package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.round.RoundRequests.BestsResponse;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundsPage;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** A logged-in player's saved rounds (ADR 0012). Both endpoints need a login (SecurityConfig). */
@RestController
class RoundController {

  private final RoundService rounds;
  private final RateLimits limits;

  RoundController(RoundService rounds, RateLimits limits) {
    this.rounds = rounds;
    this.limits = limits;
  }

  /**
   * Saves a finished round: 201, or 200 if this round id was saved before. Rate limited per account
   * (ADR 0015): only a newly saved round counts, not a repeat or a rejected one.
   */
  @PostMapping("/rounds")
  ResponseEntity<RoundSummary> save(
      @AuthenticationPrincipal UserDetails user, @Valid @RequestBody SaveRoundRequest body) {
    // A repeat (e.g. a retry after a lost answer) is answered before the limit, so it gets its
    // 200 even when the player has no tokens left.
    Optional<RoundSummary> existing = rounds.saved(user.getUsername(), body.id());
    if (existing.isPresent()) return ResponseEntity.ok(existing.get());
    String account = user.getUsername().toLowerCase(Locale.ROOT);
    limits.savingRounds().take(account);
    RoundService.Saved saved;
    try {
      saved = rounds.save(user.getUsername(), body);
    } catch (RuntimeException e) {
      limits.savingRounds().giveBack(account);
      throw e;
    }
    // Saved meanwhile by the same round sent twice at once.
    if (!saved.created()) limits.savingRounds().giveBack(account);
    return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(saved.round());
  }

  /**
   * A page of the player's rounds, newest saved first: the first page, or the one after the round
   * {@code before} (the previous page's {@code next}).
   */
  @GetMapping("/rounds/mine")
  RoundsPage mine(
      @AuthenticationPrincipal UserDetails user, @RequestParam(required = false) UUID before) {
    RoundService.Page page = rounds.rounds(user.getUsername(), before);
    return new RoundsPage(page.rounds(), page.next());
  }

  /** The player's best round for each mode they played. */
  @GetMapping("/rounds/mine/bests")
  BestsResponse bests(@AuthenticationPrincipal UserDetails user) {
    return new BestsResponse(rounds.bests(user.getUsername()));
  }
}
