package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundsResponse;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** A logged-in player's saved rounds (ADR 0012). Both endpoints need a login (SecurityConfig). */
@RestController
class RoundController {

  private final RoundService rounds;

  RoundController(RoundService rounds) {
    this.rounds = rounds;
  }

  /** Saves a finished round: 201, or 200 if this round id was saved before. */
  @PostMapping("/rounds")
  ResponseEntity<RoundSummary> save(
      @AuthenticationPrincipal UserDetails user, @Valid @RequestBody SaveRoundRequest body) {
    RoundService.Saved saved = rounds.save(user.getUsername(), body);
    return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(saved.round());
  }

  /** The player's most recent rounds, newest saved first. */
  @GetMapping("/rounds/mine")
  RoundsResponse mine(@AuthenticationPrincipal UserDetails user) {
    return new RoundsResponse(rounds.recentRounds(user.getUsername()));
  }
}
