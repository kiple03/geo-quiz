package io.github.kiple03.geoquiz.progress;

/**
 * How far a player is with one country in one game (ADR 0057): not yet, spotted (right once) or
 * discovered (right in two rounds). A right answer takes it a step on, a miss a step back.
 */
enum Steps {
  NOT_YET,
  SPOTTED,
  DISCOVERED;

  Steps after(boolean right) {
    int step = ordinal() + (right ? 1 : -1);
    return values()[Math.clamp(step, 0, values().length - 1)];
  }

  /**
   * Where a history leads: a letter per round that asked the country, first saved first, {@code R}
   * for right and {@code W} for wrong.
   */
  static Steps of(String history) {
    Steps now = NOT_YET;
    for (char answer : history.toCharArray()) now = now.after(answer == 'R');
    return now;
  }
}
