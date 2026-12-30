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
import java.util.Optional;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;

/** Reading the voyage's folder (ADR 0068). */
class VoyagePacksTests {

  /** Half an hour into 5 January in Oslo, still the 4th in UTC. */
  private static final Instant NOW = Instant.parse("2027-01-04T23:30:00Z");

  @TempDir private Path dir;

  private VoyagePacks packs() {
    return packs(false);
  }

  private VoyagePacks packs(boolean tryOut) {
    return new VoyagePacks(
        new VoyageProperties(dir.toString(), "", tryOut),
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
            new VoyagePacks(
                    new VoyageProperties("", "", false), new CountryData(), Clock.systemUTC())
                .current())
        .isEmpty();
  }

  @Test
  void neverGivesAPictureOfADayToCome() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    VoyagePacks packs = packs();
    assertThat(packs.picture("departure.webp")).isPresent();
    assertThat(packs.picture("departure-ink.webp")).isPresent();
    assertThat(packs.picture("day-5.webp")).isPresent();
    assertThat(packs.picture("day-6.webp")).isEmpty();
    assertThat(packs.picture("day-6-stamp.webp")).isEmpty();
    // Its mist has the light of the day.
    assertThat(packs.picture("day-5-veil.webp")).isPresent();
    assertThat(packs.picture("day-6-veil.webp")).isEmpty();
    assertThat(packs.picture("day-5-balloon.webp")).isPresent();
    assertThat(packs.picture("day-6-crew.webp")).isEmpty();
    assertThat(packs.picture("day-6-front.webp")).isEmpty();
    assertThat(packs.picture("day-7-reef.webp")).isEmpty();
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
  void readsABrokenVoyageAgainOnceItsMissingPictureIsThere() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    Path picture = dir.resolve("pictures/day-9.webp");
    Files.delete(picture);
    VoyagePacks packs = packs();
    packs.reload();
    assertThat(packs.current()).isEmpty();

    // voyage.json stays as it is.
    Files.writeString(picture, "day-9");
    packs.reload();
    assertThat(packs.current()).isPresent();
    assertThat(packs.trouble()).isNotEqualTo(Optional.of("The newest voyage.json can't be used"));
  }

  @Test
  void aDayNeedsNoPlacesOnItsMap() throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    secondDay(voyage).remove("places");
    TestVoyage.write(dir, voyage);
    VoyagePack pack = packs().current().orElseThrow();
    assertThat(pack.days().get(1).places()).isEqualTo(new VoyagePack.Places(null, null));
  }

  @Test
  void aStretchOnFootIsSentWithItsRideAsNull() {
    String json =
        JsonMapper.builder()
            .build()
            .writeValueAsString(
                new VoyageViews.StretchView(null, null, 1, 2, null, null, null, null));
    assertThat(json).contains("\"ride\":null").doesNotContain("aboard", "ashore", "craft", "pace");
  }

  @Test
  void aVoyageToTryOutEndsToday() throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    voyage.put("start", null);
    TestVoyage.write(dir, voyage);
    assertThat(packs(true).current().orElseThrow().start()).isEqualTo(LocalDate.of(2026, 12, 25));
  }

  @Test
  void onlyAVoyageToTryOutHasItsPicturesInAnotherFolder() throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    voyage.put("pictures", "elsewhere");
    TestVoyage.write(dir, voyage);
    assertThat(packs().picture("day-1.webp")).contains(dir.resolve("pictures/day-1.webp"));
    // Nothing is in that folder, so the voyage can't be used.
    assertThat(packs(true).current()).isEmpty();
  }

  /** It would show every day to come. */
  @Test
  void theHostedSiteRefusesAVoyageThatLostItsStart() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    VoyagePacks packs = packs();
    Map<String, Object> voyage = TestVoyage.json();
    voyage.remove("start");
    TestVoyage.write(dir, voyage);
    Files.setLastModifiedTime(dir.resolve("voyage.json"), FileTime.from(NOW.plusSeconds(1)));
    packs.reload();
    assertThat(packs.current().orElseThrow().start()).isEqualTo(TestVoyage.START);
    assertThat(packs.picture("day-6.webp")).isEmpty();
    assertThat(packs.trouble()).contains("The newest voyage.json can't be used");
  }

  @Test
  void refusesAVoyageWithAMistake() throws IOException {
    refuses(day -> day.put("countryId", "GRL"));
    refuses(day -> day.put("countryId", "NOR"));
    refuses(day -> day.put("picture", Map.of("file", "none.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("picture", Map.of("file", "../day-2.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("veil", Map.of("file", "none.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("scene", "moon"));
    refuses(day -> day.put("rest", Map.of("ride", "rocket", "at", 1)));
    refuses(day -> day.put("way", List.of(balloon("rocket", "day-2.webp"))));
    refuses(day -> day.put("way", List.of(balloon("balloon", "none.webp"))));
    // Only a submarine dives.
    refuses(day ->
        day.put(
            "way",
            List.of(
                Map.of(
                    "from",
                    1,
                    "to",
                    2,
                    "craft",
                    Map.of(
                        "kind",
                        "yaks",
                        "picture",
                        "day-2.webp",
                        "crew",
                        "day-2.webp",
                        "reef",
                        day.get("picture"))))));
    refuses(day ->
        day.put("rest", Map.of("ride", "boat", "at", 1, "craft", balloon("yaks").get("craft"))));
    refuses(day ->
        day.put("way", List.of(Map.of("from", 1, "to", 1, "pack", List.of(balloon("rocket"))))));
    // It carries nobody, and only it walks in front of them.
    refuses(day -> day.put("way", List.of(balloon("pack"))));
    refuses(day ->
        day.put("way", List.of(Map.of("from", 1, "to", 1, "pack", List.of(balloon("yaks"))))));
    refuses(day -> day.put("way", List.of(Map.of("from", 1, "to", 1, "pack", List.of()))));
    refuses(day -> day.put("front", Map.of("file", "none.webp", "from", 0, "width", 5)));
    refuses(day -> day.put("ground", List.of(List.of(5, 700), List.of(1, 700))));
    refuses(day -> day.put("places", Map.of("landmark", Map.of("name", "Tower"))));
    // Stormy, and the day isn't a Sunday.
    refuses(day -> day.put("danger", Map.of("kind", "sea", "from", 0, "dark", day.get("picture"))));
    refuses(day -> day.remove("ink"));
    refuses(day -> questions(day).removeFirst());
    refuses(day -> questions(day).getLast().put("targetId", "SWE"));
    refuses(day -> questions(day).get(8).put("method", "pick"));
    refuses(day -> questions(day).get(1).put("targetId", "FRA"));
    refuses(day -> questions(day).getFirst().put("options", List.of("SWE", "FIN", "DNK", "EST")));
  }

  private static Map<String, Object> balloon(String kind) {
    return balloon(kind, "day-2.webp");
  }

  private static Map<String, Object> balloon(String kind, String crew) {
    Map<String, Object> craft = Map.of("kind", kind, "picture", "day-2.webp", "crew", crew);
    return Map.of("craft", craft, "from", -400, "to", 600);
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> questions(Map<String, Object> day) {
    return (List<Map<String, Object>>) day.get("questions");
  }

  /** The second day, changed like this, makes the whole voyage unusable. */
  private void refuses(Consumer<Map<String, Object>> change) throws IOException {
    Map<String, Object> voyage = TestVoyage.json();
    change.accept(secondDay(voyage));
    TestVoyage.write(dir, voyage);
    assertThat(packs().current()).isEmpty();
  }

  @SuppressWarnings("unchecked")
  private static Map<String, Object> secondDay(Map<String, Object> voyage) {
    return ((List<Map<String, Object>>) voyage.get("days")).get(1);
  }
}
