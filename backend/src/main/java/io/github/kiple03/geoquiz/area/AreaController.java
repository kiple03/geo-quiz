package io.github.kiple03.geoquiz.area;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaBestsResponse;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaBoard;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaPage;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaSummary;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFindRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SavedAreaResponse;
import io.github.kiple03.geoquiz.area.AreaRequests.WouldBe;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The results of "States and counties" (ADR 0069). Saving and the player's own games need a login;
 * the leaderboard and the place a round would have are public (SecurityConfig), rate limited by
 * address like the other boards (ADR 0015).
 */
@RestController
class AreaController {

  private final AreaService areas;
  private final RateLimits limits;
  private final DailyCounts counts;

  AreaController(AreaService areas, RateLimits limits, DailyCounts counts) {
    this.areas = areas;
    this.limits = limits;
    this.counts = counts;
  }

  /** Saves a finished round of finding: 201, or 200 if this id was saved before; with its place. */
  @PostMapping("/area-results/find")
  ResponseEntity<SavedAreaResponse> save(
      @AuthenticationPrincipal AccountUser user,
      @Valid @RequestBody SaveFindRequest body,
      HttpServletRequest request) {
    return save(user, body.id(), () -> areas.save(user.id(), body), request);
  }

  /** Saves a finished map: 201, or 200 if this id was saved before. */
  @PostMapping("/area-results/fill")
  ResponseEntity<SavedAreaResponse> save(
      @AuthenticationPrincipal AccountUser user,
      @Valid @RequestBody SaveFillRequest body,
      HttpServletRequest request) {
    return save(user, body.id(), () -> areas.save(user.id(), body), request);
  }

  /**
   * Shares the rounds' saving limit (by account): only a newly saved game counts. A repeat's place
   * costs a leaderboard token, like a board request; without one the repeat comes without its place
   * (as {@code FillController}).
   */
  private ResponseEntity<SavedAreaResponse> save(
      AccountUser user, UUID id, Supplier<AreaService.Saved> save, HttpServletRequest request) {
    Optional<AreaSummary> existing = areas.saved(user.id(), id);
    if (existing.isPresent()) {
      if (areas.isRanked(existing.get())) {
        try {
          limits.leaderboards().take(ClientAddress.of(request));
        } catch (TooManyRequestsException e) {
          return ResponseEntity.ok(new SavedAreaResponse(existing.get(), null));
        }
      }
      return ResponseEntity.ok(withPlace(user, existing.get()));
    }
    String account = user.getUsername().toLowerCase(Locale.ROOT);
    limits.savingRounds().take(account);
    AreaService.Saved saved;
    try {
      saved = save.get();
    } catch (RuntimeException e) {
      limits.savingRounds().giveBack(account);
      throw e;
    }
    if (!saved.created()) limits.savingRounds().giveBack(account);
    return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(withPlace(user, saved.result()));
  }

  private SavedAreaResponse withPlace(AccountUser user, AreaSummary result) {
    return new SavedAreaResponse(result, areas.placeOf(user.id(), result).orElse(null));
  }

  /** A page of the player's games, newest first; the next after {@code before}. */
  @GetMapping("/area-results/mine")
  AreaPage mine(
      @AuthenticationPrincipal AccountUser user, @RequestParam(required = false) UUID before) {
    AreaService.Page page = areas.results(user.id(), before);
    return new AreaPage(page.results(), page.next());
  }

  /** The player's best for each country and game they played. */
  @GetMapping("/area-results/mine/bests")
  AreaBestsResponse bests(@AuthenticationPrincipal AccountUser user) {
    return new AreaBestsResponse(areas.bests(user.id()));
  }

  /**
   * The one leaderboard, of a country ({@code ?country=no}). Its own path, which Spring prefers to
   * the rounds' {@code /leaderboards/{modeId}}.
   */
  @GetMapping("/leaderboards/states-and-counties")
  AreaBoard board(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam String country,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    return areas.board(country, user == null ? null : user.id());
  }

  /**
   * Where a round nobody saved would rank ({@code
   * ?country=no&game=find&score=12&durationMs=93000}), ADR 0040. Counts the game (ADR 0070), also a
   * map ({@code game=fill}), which has no rank (ADR 0075). Without a game it is a map: pages opened
   * before then ask so.
   */
  @GetMapping("/leaderboards/states-and-counties/place")
  WouldBe place(
      @AuthenticationPrincipal AccountUser user,
      @RequestParam String country,
      @RequestParam(defaultValue = AreaService.FILL) String game,
      @RequestParam(required = false) Integer score,
      @RequestParam(required = false) Long durationMs,
      HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    Integer rank = areas.rankFor(country, game, score, durationMs);
    if (user == null) counts.loggedOutGame("states-and-counties");
    return new WouldBe(rank);
  }
}
