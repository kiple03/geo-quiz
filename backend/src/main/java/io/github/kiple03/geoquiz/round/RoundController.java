package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.round.RoundRequests.BestsResponse;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundsPage;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import io.github.kiple03.geoquiz.round.RoundRequests.SavedRoundResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** A logged-in player's saved rounds (ADR 0012). Both endpoints need a login (SecurityConfig). */
@RestController
class RoundController {

  private final RoundService rounds;
  private final BoardPlaces places;
  private final RateLimits limits;

  RoundController(RoundService rounds, BoardPlaces places, RateLimits limits) {
    this.rounds = rounds;
    this.places = places;
    this.limits = limits;
  }

  /**
   * Saves a finished round: 201, or 200 if this round id was saved before; either way with the
   * player's place on the round's board (ADR 0022). Rate limited per account (ADR 0015): only a
   * newly saved round counts, not a repeat or a rejected one.
   */
  @PostMapping("/rounds")
  ResponseEntity<SavedRoundResponse> save(
      @AuthenticationPrincipal AccountUser user, @Valid @RequestBody SaveRoundRequest body) {
    // A repeat (e.g. a retry after a lost answer) is answered before the limit, so it gets its
    // 200 even when the player has no tokens left. Its place is one board query, no more than a
    // board request, which the client could make anyway.
    Optional<RoundSummary> existing = rounds.saved(user.id(), body.id());
    if (existing.isPresent()) return ResponseEntity.ok(withPlace(user, existing.get()));
    String account = user.getUsername().toLowerCase(Locale.ROOT);
    limits.savingRounds().take(account);
    RoundService.Saved saved;
    try {
      saved = rounds.save(user.id(), body);
    } catch (RuntimeException e) {
      limits.savingRounds().giveBack(account);
      throw e;
    }
    // Saved meanwhile by the same round sent twice at once.
    if (!saved.created()) limits.savingRounds().giveBack(account);
    return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(withPlace(user, saved.round()));
  }

  private SavedRoundResponse withPlace(AccountUser user, RoundSummary round) {
    BoardPlaces.SavedRound saved =
        new BoardPlaces.SavedRound(
            user.id(),
            round.id(),
            round.modeId(),
            round.method(),
            round.regions(),
            round.total(),
            Duration.between(round.startedAt(), round.finishedAt()));
    return new SavedRoundResponse(round, places.placeOf(saved).orElse(null));
  }

  /**
   * A page of the player's rounds, newest saved first: the first page, or the one after the round
   * {@code before} (the previous page's {@code next}). With {@code mode}, only that game's rounds
   * (ADR 0022).
   */
  @GetMapping("/rounds/mine")
  RoundsPage mine(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam(required = false) String mode,
      @RequestParam(required = false) UUID before) {
    RoundService.Page page = rounds.rounds(user.id(), mode, before);
    return new RoundsPage(page.rounds(), page.next());
  }

  /** The player's best round for each mode, answer method and regions they played. */
  @GetMapping("/rounds/mine/bests")
  BestsResponse bests(@AuthenticationPrincipal AccountUser user) {
    return new BestsResponse(rounds.bests(user.id()));
  }
}
