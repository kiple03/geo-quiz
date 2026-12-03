package io.github.kiple03.geoquiz.round;

import java.util.Set;

/**
 * The game modes a round can be saved for (ADR 0012). Keep in step with the frontend's {@code
 * frontend/src/game/modes/registry.ts}: a new mode adds its id here too.
 *
 * <p>Every mode listed here must follow the rule {@link RoundRules} scores with: an answer is right
 * exactly when it is the id of the country asked about.
 */
public final class GameModes {

  private GameModes() {}

  public static final Set<String> IDS =
      Set.of("map-click", "capital", "capital-country", "flag-name", "flag-pick");
}
