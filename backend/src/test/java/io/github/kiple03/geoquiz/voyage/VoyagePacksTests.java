package io.github.kiple03.geoquiz.voyage;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.round.CountryData;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Reading the voyage's folder (ADR 0068). */
class VoyagePacksTests {

  /** Half an hour into 5 January in Oslo, still the 4th in UTC. */
  private static final Instant NOW = Instant.parse("2027-01-04T23:30:00Z");

  @TempDir private Path dir;

  private VoyagePacks packs() {
    return new VoyagePacks(
        new VoyageProperties(dir.toString(), ""),
        new CountryData(),
        Clock.fixed(NOW, ZoneOffset.UTC));
  }

  @Test
  void readsTheVoyageOfADayThatBeginsAtMidnightInOslo() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    VoyagePacks packs = packs();
    assertThat(packs.today()).isEqualTo(LocalDate.of(2027, 1, 5));
    assertThat(packs.current().orElseThrow().on(packs.today()).orElseThrow().countryId())
        .isEqualTo("CAN");
  }

  @Test
  void hasNoVoyageWithoutAFolderOrAFile() {
    assertThat(packs().current()).isEmpty();
    assertThat(
            new VoyagePacks(new VoyageProperties("", ""), new CountryData(), Clock.systemUTC())
                .current())
        .isEmpty();
  }

  @Test
  void neverGivesAPictureOfADayToCome() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    VoyagePacks packs = packs();
    assertThat(packs.picture("departure.webp")).isPresent();
    assertThat(packs.picture("day-5.webp")).isPresent();
    assertThat(packs.picture("day-6.webp")).isEmpty();
    assertThat(packs.picture("day-6-stamp.webp")).isEmpty();
    // A file that is there, but not the voyage's.
    assertThat(packs.picture("../voyage.json")).isEmpty();
  }

  @Test
  void takesInAChangedFileAndKeepsTheOldVoyageIfItIsBroken() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    VoyagePacks packs = packs();
    Path file = dir.resolve("voyage.json");

    Files.writeString(file, "{");
    Files.setLastModifiedTime(file, FileTime.from(NOW.plusSeconds(1)));
    packs.reload();
    assertThat(packs.current().orElseThrow().length()).isEqualTo(197);

    Map<String, Object> shorter = TestVoyage.json();
    shorter.put("length", 100);
    TestVoyage.write(dir, shorter);
    Files.setLastModifiedTime(file, FileTime.from(NOW.plusSeconds(2)));
    packs.reload();
    assertThat(packs.current().orElseThrow().length()).isEqualTo(100);
  }

  @Test
  void aVoyageToTryOutEndsToday() throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    voyage.put("start", null);
    TestVoyage.write(dir, voyage);
    assertThat(packs().current().orElseThrow().start()).isEqualTo(LocalDate.of(2026, 12, 25));
  }

  @Test
  void refusesAVoyageWithAMistake() throws IOException {
    refuses(day -> day.put("countryId", "GRL"));
    refuses(day -> day.put("countryId", "NOR"));
    refuses(day -> day.put("picture", Map.of("file", "none.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("picture", Map.of("file", "../day-2.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("scene", "moon"));
    refuses(day -> day.put("rest", Map.of("ride", "rocket", "at", 1)));
    // Stormy, and the day isn't a Sunday.
    refuses(day -> day.put("danger", Map.of("kind", "sea", "from", 0, "dark", day.get("picture"))));
    refuses(day -> day.remove("ink"));
    refuses(day -> questions(day).removeFirst());
    refuses(day -> questions(day).getLast().put("targetId", "SWE"));
    refuses(day -> questions(day).get(8).put("method", "pick"));
    refuses(day -> questions(day).get(1).put("targetId", "FRA"));
    refuses(day -> questions(day).getFirst().put("options", List.of("SWE", "FIN", "DNK", "EST")));
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> questions(Map<String, Object> day) {
    return (List<Map<String, Object>>) day.get("questions");
  }

  /** The second day, changed like this, makes the whole voyage unusable. */
  @SuppressWarnings("unchecked")
  private void refuses(Consumer<Map<String, Object>> change) throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    change.accept(((List<Map<String, Object>>) voyage.get("days")).get(1));
    TestVoyage.write(dir, voyage);
    assertThat(packs().current()).isEmpty();
  }
}
