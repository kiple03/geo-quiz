package io.github.kiple03.geoquiz.round;

import java.util.List;
import java.util.UUID;

/**
 * Works out what a saved round changed on its player's globe (ADR 0057). Implemented by the
 * progress package; an interface so this one doesn't depend on it (as {@link BoardPlaces}).
 */
public interface RoundProgress {

  /**
   * What a round changed, as country ids in the order asked. Countries that stayed as they were are
   * in none.
   *
   * @param discovered right for the second time
   * @param spotted right for the first time
   */
  record Changes(List<String> discovered, List<String> spotted) {}

  /**
   * What the player's saved round changed, counting the rounds saved before it; null for a game
   * that counts on no globe (ADR 0076).
   */
  Changes changesBy(long userId, UUID roundId);
}
