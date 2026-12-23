package io.github.kiple03.geoquiz.progress;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.progress.ProgressService.Progress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import java.util.Locale;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The logged-in player's globe (ADR 0057). Needs a login (SecurityConfig). It goes through all
 * their answers, so it is rate limited per account (ADR 0015).
 */
@RestController
class ProgressController {

  private final ProgressService progress;
  private final RateLimits limits;

  ProgressController(ProgressService progress, RateLimits limits) {
    this.progress = progress;
    this.limits = limits;
  }

  @GetMapping("/progress/mine")
  Progress mine(@AuthenticationPrincipal AccountUser user) {
    limits.progress().take(user.getUsername().toLowerCase(Locale.ROOT));
    return progress.of(user.id());
  }
}
