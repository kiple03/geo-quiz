package io.github.kiple03.geoquiz.city;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** The levels of Find the city (ADR 0078). Keep in step with the frontend's {@code cityGame.ts}. */
enum CityLevel {
  EASY(300),
  HARD(200),
  EXTREME(100);

  /** How far from the guess a city's edge may be and still be found. */
  final int km;

  CityLevel(int km) {
    this.km = km;
  }

  String id() {
    return name().toLowerCase(Locale.ROOT);
  }

  static Optional<CityLevel> of(String id) {
    return Arrays.stream(values()).filter(level -> level.id().equals(id)).findFirst();
  }
}
