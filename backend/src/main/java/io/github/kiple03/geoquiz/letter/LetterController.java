package io.github.kiple03.geoquiz.letter;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.letter.LetterService.LetterResult;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The player's collection in A to Z (ADR 0077). Reading and adding to it need a login; counting a
 * finished game doesn't (SecurityConfig), and is rate limited by address.
 */
@RestController
class LetterController {

  /** The game's id in the totals per day (ADR 0070): its page's in the frontend. */
  private static final String GAME = "a-to-z";

  private final LetterService letters;
  private final RateLimits limits;
  private final DailyCounts counts;

  LetterController(LetterService letters, RateLimits limits, DailyCounts counts) {
    this.letters = letters;
    this.limits = limits;
    this.counts = counts;
  }

  /** Letters to add: how many countries were found, by letter. */
  record AddLettersRequest(
      @NotNull @NotEmpty @Size(max = 26) Map<@NotNull String, @NotNull Integer> found) {}

  record LettersResponse(List<LetterResult> letters) {}

  @GetMapping("/letters/mine")
  LettersResponse mine(@AuthenticationPrincipal AccountUser user) {
    return new LettersResponse(letters.lettersOf(user.id()));
  }

  /** Adds letters, the better of each, and answers with all of them. */
  @PostMapping("/letters/mine")
  LettersResponse add(
      @AuthenticationPrincipal AccountUser user, @Valid @RequestBody AddLettersRequest body) {
    limits.savingRounds().take(user.getUsername().toLowerCase(Locale.ROOT));
    letters.add(user.id(), body.found());
    return new LettersResponse(letters.lettersOf(user.id()));
  }

  /** Counts a finished game: only that there was one. */
  @PostMapping("/letters/games")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void count(@AuthenticationPrincipal AccountUser user, HttpServletRequest request) {
    limits.leaderboards().take(ClientAddress.of(request));
    if (user == null) counts.loggedOutGame(GAME);
    else counts.loggedInGame(GAME);
  }
}
