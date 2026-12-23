package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.round.RoundRequests.BestsResponse;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundsPage;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import io.github.kiple03.geoquiz.round.RoundRequests.SavedRoundResponse;
import jakarta.servlet.http.HttpServletRequest;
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
  private final RoundProgress progress;
  private final RateLimits limits;

  RoundController(
      RoundService rounds, BoardPlaces places, RoundProgress progress, RateLimits limits) {
    this.rounds = rounds;
    this.places = places;
    this.progress = progress;
    this.limits = limits;
  }

  /**
   * Saves a finished round: 201, or 200 if this round id was saved before; either way with the
   * player's place on the round's board (ADR 0022) and what it changed on their globe (ADR 0057).
   * Rate limited per account (ADR 0015): only a newly saved round counts, not a repeat or a
   * rejected one.
   */
  @PostMapping("/rounds")
  ResponseEntity<SavedRoundResponse> save(
      @AuthenticationPrincipal AccountUser user,
      @Valid @RequestBody SaveRoundRequest body,
      HttpServletRequest request) {
    // A repeat (e.g. a retry after a lost answer) is answered before the saving limit, so it gets
    // its 200 even when the player has no tokens left. Its place is a board query, so it costs a
    // leaderboard token, like a board request; without one the repeat comes without its place. What
    // it changed on the globe costs a token of that in the same way.
    String account = user.getUsername().toLowerCase(Locale.ROOT);
    Optional<RoundSummary> existing = rounds.saved(user.id(), body.id());
    if (existing.isPresent()) {
      RoundSummary round = existing.get();
      BoardPlaces.SavedRound saved = boardRound(user, round);
      if (places.couldBeOnABoard(saved)) {
        try {
          limits.leaderboards().take(ClientAddress.of(request));
        } catch (TooManyRequestsException e) {
          return ResponseEntity.ok(
              new SavedRoundResponse(round, null, repeatedChanges(user, account, round)));
        }
      }
      return ResponseEntity.ok(
          new SavedRoundResponse(
              round, placeOf(user, round), repeatedChanges(user, account, round)));
    }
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
        .body(
            new SavedRoundResponse(
                saved.round(),
                placeOf(user, saved.round()),
                progress.changesBy(user.id(), saved.round().id())));
  }

  private BoardPlace placeOf(AccountUser user, RoundSummary round) {
    return places.placeOf(boardRound(user, round)).orElse(null);
  }

  /** What a round saved before changed on the globe; null without a token left for it. */
  private RoundProgress.Changes repeatedChanges(
      AccountUser user, String account, RoundSummary round) {
    try {
      limits.progress().take(account);
    } catch (TooManyRequestsException e) {
      return null;
    }
    return progress.changesBy(user.id(), round.id());
  }

  private static BoardPlaces.SavedRound boardRound(AccountUser user, RoundSummary round) {
    return new BoardPlaces.SavedRound(
        user.id(),
        round.id(),
        round.modeId(),
        round.method(),
        round.regions(),
        round.territories(),
        round.total(),
        Duration.ofMillis(round.durationMs()));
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

  /**
   * The player's best round for each mode, answer method, regions and territories setting they
   * played.
   */
  @GetMapping("/rounds/mine/bests")
  BestsResponse bests(@AuthenticationPrincipal AccountUser user) {
    return new BestsResponse(rounds.bests(user.id()));
  }
}
