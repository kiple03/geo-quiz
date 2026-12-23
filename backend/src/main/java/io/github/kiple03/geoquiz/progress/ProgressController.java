package io.github.kiple03.geoquiz.progress;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.progress.ProgressService.Progress;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** The logged-in player's globe (ADR 0057). Needs a login (SecurityConfig). */
@RestController
class ProgressController {

  private final ProgressService progress;

  ProgressController(ProgressService progress) {
    this.progress = progress;
  }

  @GetMapping("/progress/mine")
  Progress mine(@AuthenticationPrincipal AccountUser user) {
    return progress.of(user.id());
  }
}
