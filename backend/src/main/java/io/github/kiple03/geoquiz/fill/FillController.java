package io.github.kiple03.geoquiz.fill;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.fill.FillRequests.FillBestsResponse;
import io.github.kiple03.geoquiz.fill.FillRequests.FillBoard;
import io.github.kiple03.geoquiz.fill.FillRequests.FillPage;
import io.github.kiple03.geoquiz.fill.FillRequests.FillRanks;
import io.github.kiple03.geoquiz.fill.FillRequests.FillSummary;
import io.github.kiple03.geoquiz.fill.FillRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.fill.FillRequests.SavedFillResponse;
import io.github.kiple03.geoquiz.fill.FillRequests.WouldBe;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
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

/**
 * Fill the map's results (ADR 0047). Saving and the player's own games need a login; the boards and
 * the place a game would have are public (SecurityConfig), rate limited by address like the other
 * boards (ADR 0015).
 */
@RestController
class FillController {

  private final FillService fill;
  private final RateLimits limits;
  private final DailyCounts counts;

  FillController(FillService fill, RateLimits limits, DailyCounts counts) {
    this.fill = fill;
    this.limits = limits;
    this.counts = counts;
  }

  /**
   * Saves a finished game: 201, or 200 if this id was saved before; with the player's place on the
   * game's board. Shares the rounds' saving limit (by account): only a newly saved game counts. A
   * repeat's place costs a leaderboard token, like a board request; without one the repeat comes
   * without its place (as {@code RoundController}).
   */
  @PostMapping("/fill-results")
  ResponseEntity<SavedFillResponse> save(
      @AuthenticationPrincipal AccountUser user,
      @Valid @RequestBody SaveFillRequest body,
      HttpServletRequest request) {
    Optional<FillSummary> existing = fill.saved(user.id(), body.id());
    if (existing.isPresent()) {
      if (fill.isOnABoard(existing.get())) {
        try {
          limits.leaderboards().take(ClientAddress.of(request));
        } catch (TooManyRequestsException e) {
          return ResponseEntity.ok(new SavedFillResponse(existing.get(), null));
        }
      }
      return ResponseEntity.ok(withPlace(user, existing.get()));
    }
    String account = user.getUsername().toLowerCase(Locale.ROOT);
    limits.savingRounds().take(account);
    FillService.Saved saved;
    try {
      saved = fill.save(user.id(), body);
    } catch (RuntimeException e) {
      limits.savingRounds().giveBack(account);
      throw e;
    }
    if (!saved.created()) limits.savingRounds().giveBack(account);
    return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(withPlace(user, saved.result()));
  }

  private SavedFillResponse withPlace(AccountUser user, FillSummary result) {
    return new SavedFillResponse(result, fill.placeOf(user.id(), result).orElse(null));
  }

  /** A page of the player's games, newest first; the next after {@code before}. */
  @GetMapping("/fill-results/mine")
  FillPage mine(
      @AuthenticationPrincipal AccountUser user, @RequestParam(required = false) UUID before) {
    FillService.Page page = fill.results(user.id(), before);
    return new FillPage(page.results(), page.next());
  }

  /** The player's best game for each region and hard setting they played. */
  @GetMapping("/fill-results/mine/bests")
  FillBestsResponse bests(@AuthenticationPrincipal AccountUser user) {
    return new FillBestsResponse(fill.bests(user.id()));
  }

  /**
   * The board of a region and hard setting ({@code ?region=Europe&hard=true}, ADR 0054); without
   * them the whole world in normal mode. Its own path, which Spring prefers to the rounds' {@code
   * /leaderboards/{modeId}}.
   */
  @GetMapping("/leaderboards/fill-the-map")
  FillBoard board(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam(required = false) String region,
      @RequestParam(defaultValue = "false") boolean hard,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return fill.board(region, hard, user == null ? null : user.id());
  }

  /**
   * The logged-in player's rank on the world's and every region's board, normal or {@code
   * ?hard=true} (ADR 0063), like the rounds' boards. Needs a login.
   */
  @GetMapping("/leaderboards/fill-the-map/mine")
  FillRanks ranks(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam(defaultValue = "false") boolean hard,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return new FillRanks(fill.ranksOf(user.id(), hard));
  }

  /**
   * Where a game nobody saved would rank on the board of its region and hard setting ({@code
   * ?region=Europe&hard=true&found=41&durationMs=272000}), ADR 0040. Counts the game (ADR 0070).
   */
  @GetMapping("/leaderboards/fill-the-map/place")
  WouldBe place(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam(required = false) String region,
      @RequestParam(defaultValue = "false") boolean hard,
      @RequestParam(required = false) Integer found,
      @RequestParam(required = false) Long durationMs,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    Integer rank = fill.rankFor(region, hard, found, durationMs);
    if (user == null) counts.loggedOutGame("fill-the-map");
    return new WouldBe(rank);
  }
}
