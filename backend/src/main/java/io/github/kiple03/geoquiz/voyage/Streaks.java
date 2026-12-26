package io.github.kiple03.geoquiz.voyage;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.SortedSet;
import java.util.function.Predicate;

/**
 * A player's days in a row on the voyage (ADR 0068), worked out from the days they finished: never
 * stored, so there is one rule and nothing to keep in step.
 *
 * @param days finished in a row; a day saved by a day off doesn't count, but doesn't end it either
 * @param daysOff how many the player has left
 * @param saved the missed days a day off was used for
 */
record Streaks(int days, int daysOff, Set<LocalDate> saved) {

  /** More can't be saved up. */
  static final int MOST_DAYS_OFF = 2;

  /**
   * @param finished the days the player finished
   * @param end the first day that doesn't count (yet)
   * @param earnsDayOff whether finishing that day's round gives a day off: a stormy one
   */
  static Streaks before(
      LocalDate end, SortedSet<LocalDate> finished, Predicate<LocalDate> earnsDayOff) {
    SortedSet<LocalDate> counted = finished.headSet(end);
    int days = 0;
    int daysOff = 0;
    int missed = 0;
    Set<LocalDate> saved = new HashSet<>();
    if (counted.isEmpty()) return new Streaks(0, 0, saved);
    // Up to and with the end: the days missed just before it are settled there.
    for (LocalDate day = counted.first(); !day.isAfter(end); day = day.plusDays(1)) {
      if (!day.equals(end) && !counted.contains(day)) {
        missed++;
        continue;
      }
      // Days off are only used if they save the voyage: all the missed days, or none.
      if (missed > 0 && missed <= daysOff) {
        daysOff -= missed;
        for (int back = 1; back <= missed; back++) saved.add(day.minusDays(back));
      } else if (missed > 0) {
        days = 0;
      }
      missed = 0;
      if (day.equals(end)) break;
      days++;
      if (earnsDayOff.test(day)) daysOff = Math.min(MOST_DAYS_OFF, daysOff + 1);
    }
    return new Streaks(days, daysOff, saved);
  }
}
