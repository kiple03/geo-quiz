package io.github.kiple03.geoquiz.overland;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/**
 * How many countries the perfect route of a journey has between its ends (ADR 0080). Keep in step
 * with the frontend's {@code overlandResults.ts}.
 */
enum JourneyLength {
  SHORT(2, 3),
  MEDIUM(4, 6),
  LONG(7, 10);

  private final int from;
  private final int to;

  JourneyLength(int from, int to) {
    this.from = from;
    this.to = to;
  }

  boolean has(int between) {
    return between >= from && between <= to;
  }

  String id() {
    return name().toLowerCase(Locale.ROOT);
  }

  static Optional<JourneyLength> of(String id) {
    return Arrays.stream(values()).filter(length -> length.id().equals(id)).findFirst();
  }
}
