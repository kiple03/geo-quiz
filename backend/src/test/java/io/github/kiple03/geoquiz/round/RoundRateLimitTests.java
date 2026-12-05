package io.github.kiple03.geoquiz.round;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.account.User;
import io.github.kiple03.geoquiz.ratelimit.RateLimit;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Which saves count against the player's limit (ADR 0015), in the race that can't be caused over
 * HTTP: the same round sent twice at once. The controller is called directly.
 */
class RoundRateLimitTests {

  private final RoundService rounds = mock(RoundService.class);
  private final RateLimits limits = mock(RateLimits.class);
  private final RateLimit savingRounds = mock(RateLimit.class);
  private final RoundController controller = new RoundController(rounds, limits);
  private final AccountUser ann = AccountUser.of(new User(7L, "Ann", "x", Instant.now(), null, 0));
  private final SaveRoundRequest body = mock(SaveRoundRequest.class);

  @BeforeEach
  void limits() {
    when(limits.savingRounds()).thenReturn(savingRounds);
    when(body.id()).thenReturn(UUID.randomUUID());
    when(rounds.saved(anyLong(), any())).thenReturn(Optional.empty());
  }

  @Test
  void aRoundSavedMeanwhileGivesItsTokenBack() {
    when(rounds.save(7L, body)).thenReturn(new RoundService.Saved(null, false));

    controller.save(ann, body);

    verify(savingRounds).take("ann");
    verify(savingRounds).giveBack("ann");
  }

  @Test
  void aNewRoundKeepsItsToken() {
    when(rounds.save(7L, body)).thenReturn(new RoundService.Saved(null, true));

    controller.save(ann, body);

    verify(savingRounds).take("ann");
    verify(savingRounds, never()).giveBack(anyString());
  }
}
