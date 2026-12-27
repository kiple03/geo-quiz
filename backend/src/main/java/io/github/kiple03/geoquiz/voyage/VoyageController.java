package io.github.kiple03.geoquiz.voyage;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import io.github.kiple03.geoquiz.voyage.VoyageViews.FinishRequest;
import io.github.kiple03.geoquiz.voyage.VoyageViews.RoundView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.VoyageView;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The Daily voyage (ADR 0068), public like every game (SecurityConfig): a logged-out player can
 * play too, and gets the same answers, but nothing is stored. Rate limited by address.
 */
@RestController
class VoyageController {

  private static final MediaType WEBP = MediaType.parseMediaType("image/webp");

  private final VoyageService voyage;
  private final VoyagePacks packs;
  private final RateLimits limits;
  private final DailyCounts counts;

  VoyageController(VoyageService voyage, VoyagePacks packs, RateLimits limits, DailyCounts counts) {
    this.voyage = voyage;
    this.packs = packs;
    this.limits = limits;
    this.counts = counts;
  }

  /** The voyage today, with the arrival if the logged-in player has finished the round. */
  @GetMapping("/voyage")
  VoyageView today(@AuthenticationPrincipal AccountUser user, HttpServletRequest request) {
    limits.voyage().take(ClientAddress.of(request));
    return voyage.today(user == null ? null : user.id());
  }

  /** Today's ten questions, the same for everyone. */
  @GetMapping("/voyage/round")
  RoundView round(HttpServletRequest request) {
    limits.voyage().take(ClientAddress.of(request));
    return voyage.round();
  }

  /**
   * Finishes the day's round: the voyage of that day, with the arrival. Saved for a logged-in
   * player, once a day: the first one finished counts, and a second one gets the first's result.
   *
   * @param again whether the browser got an answer for this round before: a logged-out player's is
   *     sent on every visit that day, but counted once (ADR 0070)
   */
  @PostMapping("/voyage/round")
  VoyageView finish(
      @AuthenticationPrincipal AccountUser user,
      @Valid @RequestBody FinishRequest body,
      @RequestParam(defaultValue = "false") boolean again,
      HttpServletRequest request) {
    limits.voyage().take(ClientAddress.of(request));
    VoyageView view = voyage.finish(user == null ? null : user.id(), body);
    if (user == null && !again) counts.loggedOutGame("daily-voyage");
    return view;
  }

  /**
   * A picture of the voyage. Never changes under its name, so a browser asks once. Limited by
   * {@code RequestLimitFilter}.
   */
  @GetMapping("/voyage/pictures/{name}")
  ResponseEntity<Resource> picture(@PathVariable String name) {
    return packs
        .picture(name)
        .<ResponseEntity<Resource>>map(file ->
            ResponseEntity.ok()
                .contentType(WEBP)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .body(new FileSystemResource(file)))
        .orElseGet(() -> ResponseEntity.notFound().cacheControl(CacheControl.noStore()).build());
  }

  @ExceptionHandler
  ProblemDetail noVoyage(NoVoyageException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "There is no voyage today.");
  }
}
