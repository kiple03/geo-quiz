package io.github.kiple03.geoquiz.progress;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * The three maps on a player's globe (ADR 0057), and the game modes that fill each. Every answer
 * method counts. A round mode is on one of them or in {@link #OFF_GLOBE} ({@code GlobeGameTests});
 * Fill the map isn't a mode and doesn't count.
 */
enum GlobeGame {
  COUNTRIES("map-click"),
  CAPITALS("capital", "capital-country"),
  FLAGS("flag-name", "flag-pick");

  /** The modes that count on none (ADR 0076). */
  static final Set<String> OFF_GLOBE = Set.of("outline-name", "outline-pick");

  final List<String> modes;

  GlobeGame(String... modes) {
    this.modes = List.of(modes);
  }

  /** The map a mode fills; empty for one that counts on none. */
  static Optional<GlobeGame> of(String modeId) {
    if (OFF_GLOBE.contains(modeId)) return Optional.empty();
    return Arrays.stream(values())
        .filter(game -> game.modes.contains(modeId))
        .findFirst()
        .or(() -> {
          throw new IllegalArgumentException("no globe for " + modeId);
        });
  }

  /** The modes with their game, as an SQL table {@code (mode_id, game)}. */
  static final String SQL_TABLE =
      Arrays.stream(values())
          .flatMap(
              game -> game.modes.stream().map(mode -> "('%s', '%s')".formatted(mode, game.name())))
          .collect(Collectors.joining(", ", "(VALUES ", ") AS globe (mode_id, game)"));
}
