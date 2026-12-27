package io.github.kiple03.geoquiz.voyage;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Days in a row and days off (ADR 0068). January 2027: Sundays are the 3rd, 10th and 17th. */
class StreaksTests {

  private static LocalDate jan(int day) {
    return LocalDate.of(2027, 1, day);
  }

  /** As seen on the {@code today}th, before that day's round. */
  private static Streaks on(int today, int... finished) {
    return Streaks.before(
        jan(today),
        Arrays.stream(finished)
            .mapToObj(StreaksTests::jan)
            .collect(Collectors.toCollection(TreeSet::new)),
        day -> day.getDayOfWeek() == DayOfWeek.SUNDAY);
  }

  @Test
  void countsDaysInARowUntilOneIsMissed() {
    assertThat(on(1).days()).isZero();
    assertThat(on(3, 1, 2)).isEqualTo(new Streaks(2, 0, Set.of()));
    // The 3rd was missed.
    assertThat(on(4, 1, 2)).isEqualTo(new Streaks(0, 0, Set.of()));
    assertThat(on(6, 1, 2, 4, 5)).isEqualTo(new Streaks(2, 0, Set.of()));
  }

  @Test
  void todayDoesNotCountYet() {
    assertThat(on(3, 1, 2, 3).days()).isEqualTo(2);
  }

  @Test
  void aSundayEarnsADayOffThatSavesOneMissedDay() {
    assertThat(on(4, 2, 3)).isEqualTo(new Streaks(2, 1, Set.of()));
    // The 4th was missed: saved, and it doesn't count as a day itself.
    assertThat(on(5, 2, 3)).isEqualTo(new Streaks(2, 0, Set.of(jan(4))));
    assertThat(on(7, 2, 3, 5, 6)).isEqualTo(new Streaks(4, 0, Set.of(jan(4))));
  }

  @Test
  void moreMissedDaysThanDaysOffEndTheVoyageAndKeepTheDaysOff() {
    assertThat(on(6, 2, 3)).isEqualTo(new Streaks(0, 1, Set.of()));
    // Kept for later.
    assertThat(on(8, 2, 3, 6)).isEqualTo(new Streaks(1, 0, Set.of(jan(7))));
  }

  @Test
  void twoDaysOffAreTheMostAndSaveTwoDays() {
    int[] threeSundays = {3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17};
    assertThat(on(18, threeSundays)).isEqualTo(new Streaks(15, 2, Set.of()));
    assertThat(on(20, threeSundays)).isEqualTo(new Streaks(15, 0, Set.of(jan(18), jan(19))));
    assertThat(on(21, threeSundays)).isEqualTo(new Streaks(0, 2, Set.of()));
  }
}
