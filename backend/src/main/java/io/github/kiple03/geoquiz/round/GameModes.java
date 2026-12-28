package io.github.kiple03.geoquiz.round;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The game modes a round can be saved for (ADR 0012), and the answer methods each offers (ADR
 * 0022). Keep in step with the frontend's modes ({@code frontend/src/game/modes/<mode>/mode.ts},
 * their {@code id} and {@code answerMethods}): a new mode adds its id and methods here too.
 *
 * <p>Every mode listed here must follow the rule {@link RoundRules} scores with: an answer is right
 * exactly when it is the id of the country asked about.
 */
public final class GameModes {

  private GameModes() {}

  /** Clicking the country on the map. */
  public static final String CLICK = "click";

  /** Picking from four options. */
  public static final String PICK = "pick";

  /** Typing the name; the client matches the text to a country (ADR 0022). */
  public static final String TYPE = "type";

  /** Each mode's answer methods, its default first. */
  public static final Map<String, List<String>> METHODS =
      Map.of(
          "map-click", List.of(CLICK, TYPE),
          "capital", List.of(PICK, TYPE),
          "capital-country", List.of(PICK, TYPE),
          "flag-name", List.of(PICK, TYPE),
          "flag-pick", List.of(PICK),
          "outline-name", List.of(PICK, TYPE),
          "outline-pick", List.of(PICK));

  public static final Set<String> IDS = METHODS.keySet();

  /**
   * The answer methods with leaderboards, for the modes where that isn't all of them (ADR 0076);
   * rounds of the others only count for the player's own bests.
   */
  static final Map<String, List<String>> RANKED =
      Map.of("outline-name", List.of(PICK), "outline-pick", List.of());

  /** Whether rounds of {@code modeId} answered by {@code method} can be on a leaderboard. */
  public static boolean isRanked(String modeId, String method) {
    return offers(modeId, method)
        && RANKED.getOrDefault(modeId, METHODS.get(modeId)).contains(method);
  }

  /** Whether {@code modeId} is a known mode that offers {@code method}. */
  public static boolean offers(String modeId, String method) {
    return METHODS.getOrDefault(modeId, List.of()).contains(method);
  }
}
