package io.github.kiple03.geoquiz.progress;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * The three maps on a player's globe (ADR 0057), and the game modes that fill each. Every answer
 * method counts. Every round mode must be on one ({@code GlobeGameTests}); Fill the map isn't a
 * mode and doesn't count.
 */
enum GlobeGame {
  COUNTRIES("map-click"),
  CAPITALS("capital", "capital-country"),
  FLAGS("flag-name", "flag-pick");

  final List<String> modes;

  GlobeGame(String... modes) {
    this.modes = List.of(modes);
  }

  static GlobeGame of(String modeId) {
    return Arrays.stream(values())
        .filter(game -> game.modes.contains(modeId))
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("no globe for " + modeId));
  }

  /** The modes with their game, as an SQL table {@code (mode_id, game)}. */
  static final String SQL_TABLE =
      Arrays.stream(values())
          .flatMap(
              game -> game.modes.stream().map(mode -> "('%s', '%s')".formatted(mode, game.name())))
          .collect(Collectors.joining(", ", "(VALUES ", ") AS globe (mode_id, game)"));
}
