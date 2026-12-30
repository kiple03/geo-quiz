package io.github.kiple03.geoquiz.voyage;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.round.GameModes;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The voyage as written in {@code voyage.json} (ADR 0068, {@code docs/voyage.md}): a country a day,
 * with its pictures and the day's ten questions. Places on the painting are in its own pixels,
 * counted from where that day's country begins, so a day can be changed without the others.
 *
 * @param start the first day. Null only for trying it out ({@code geoquiz.voyage.try-out}): it then
 *     began so that today is its last day.
 * @param length how many days the whole voyage has, also those not in here yet
 * @param pictures the folder of the pictures, seen from the file's own; {@code pictures} if null,
 *     and always on the hosted site ({@code geoquiz.voyage.try-out} is off)
 * @param departure what the first day sets out from
 */
record VoyagePack(
    LocalDate start, int length, String pictures, Departure departure, List<Day> days) {

  static final int QUESTIONS = 10;
  static final int OPTIONS = 4;

  /** The last ones of every day's round are typed. */
  static final int TYPED_AT_LEAST = 2;

  /** A file's name: nothing that could lead out of the folder. */
  private static final Pattern PICTURE_NAME = Pattern.compile("[a-z0-9][a-z0-9-]*\\.webp");

  private static final Set<String> RIDES = Set.of("boat", "camels", "car", "horses", "sledge");

  /** The ones that carry the crew. */
  private static final Set<String> CRAFTS =
      Set.of("balloon", "reindeer", "steamer", "submarine", "train", "yaks");

  private static final Set<String> DANGERS = Set.of("sea", "sand", "snow", "rain");
  private static final Set<String> SCENES =
      Set.of("sea", "desert", "grass", "jungle", "mountains", "city", "snow");

  /** A piece of the painting. */
  record Picture(String file, int from, int width) {}

  record Stamp(String file, double width, List<List<Double>> outline) {}

  record Tunnel(int from, int to) {}

  /**
   * What carries the crew on a few days only, or walks in front of it ({@code pack}), so its
   * pictures are the day's (ADRs 0084 and 0086).
   *
   * @param picture without the crew; its place and size go by the kind ({@code rides.ts})
   * @param crew the crew in it, to lay over that, or six pictures of it on its way
   * @param tunnel where a train's smoke isn't seen; null for none
   * @param reef what a submarine dives to, under the painting; null if it stays on the water, and
   *     for others
   */
  record Craft(String kind, String picture, String crew, Tunnel tunnel, Picture reef) {
    Stream<String> pictures() {
      return Stream.concat(
          Stream.of(picture, crew), Stream.ofNullable(reef).map(under -> under.file()));
    }
  }

  /** A place with a ride or a craft, or with the crew on foot (neither). */
  record Stop(String ride, Craft craft, int at) {}

  /** A craft that walks in front of the crew. */
  record Pack(Craft craft, int from, int to) {}

  /**
   * A part of the way.
   *
   * @param ride null on foot and with a craft
   * @param pace how fast the crew walks to it, in px a second; null for as usual
   * @param pack what walks there in front of the crew; null for nothing
   */
  record Stretch(
      String ride,
      Craft craft,
      int from,
      int to,
      Integer aboard,
      Integer ashore,
      Integer pace,
      List<Pack> pack) {

    /** All of its crafts. */
    Stream<Craft> crafts() {
      return Stream.concat(
          Stream.ofNullable(craft), Stream.ofNullable(pack).flatMap(List::stream).map(Pack::craft));
    }
  }

  record Dock(int from, int to, String shore) {}

  /** What lies over a stormy day until its round is done. It gives nothing of the day away. */
  record Danger(String kind, int from, Picture dark, Integer water) {}

  /**
   * @param options null for a typed answer, and for the map
   */
  @JsonInclude(JsonInclude.Include.NON_NULL)
  record Question(String modeId, String method, String targetId, List<String> options) {}

  record Place(String name, List<Double> at) {}

  /** What the country's map names; either may be null. */
  @JsonInclude(JsonInclude.Include.NON_NULL)
  record Places(Place landmark, List<Place> seas) {}

  /**
   * The harbour before the first country.
   *
   * @param picture null for bare paper
   * @param ink the same in ink lines, for who missed the first day; without it they see the picture
   */
  record Departure(int width, Picture picture, Picture ink, Stop rest, int mist) {}

  /**
   * @param width how far the next country begins after this one
   * @param ink the same piece in ink lines, for who missed it; null only in a voyage to try out
   * @param veil the mist it rides through on its way here, see-through and in front of it; null for
   *     none
   * @param rest where the crew rests at the end of the day
   * @param mist where the mist begins then
   * @param left the ride it left behind on the way; null for none
   * @param way how it came here, from where it rested the day before
   * @param front what the crew passes behind on the way, see-through; null for nothing
   * @param ground where the crew walks if not at the usual height: points (x, y), straight between
   *     them; null for the usual
   * @param view the middle of what the player sees on arrival; null: the crew
   * @param scene the leaderboard's painting
   * @param places a landmark and seas for the country's map; may be left out
   * @param danger only on a stormy day
   */
  record Day(
      String countryId,
      String name,
      int width,
      Picture picture,
      Picture ink,
      Picture veil,
      Stamp stamp,
      Stop rest,
      int mist,
      Stop left,
      List<Stretch> way,
      List<Dock> docks,
      Picture front,
      List<List<Integer>> ground,
      Integer view,
      String scene,
      Places places,
      Danger danger,
      List<Question> questions) {
    Day {
      if (places == null) places = new Places(null, null);
    }
  }

  /** The day's index; negative before the voyage, and past {@code days} once it is over. */
  int indexOf(LocalDate date) {
    return Math.toIntExact(ChronoUnit.DAYS.between(start, date));
  }

  /** What the voyage has for a date; empty when it has nothing. */
  Optional<Day> on(LocalDate date) {
    int index = indexOf(date);
    return index >= 0 && index < days.size() ? Optional.of(days.get(index)) : Optional.empty();
  }

  boolean isStormy(LocalDate date) {
    return on(date).map(day -> day.danger() != null).orElse(false);
  }

  /** The pictures of a day, which nobody may have before it. */
  static Stream<String> picturesOf(Day day) {
    Stream<String> crafts =
        Stream.concat(
                day.way().stream().flatMap(Stretch::crafts), Stream.ofNullable(day.rest().craft()))
            .flatMap(Craft::pictures);
    Stream<String> others =
        Stream.of(
                Optional.of(day.picture().file()),
                Optional.ofNullable(day.ink()).map(Picture::file),
                Optional.ofNullable(day.veil()).map(Picture::file),
                Optional.of(day.stamp().file()),
                Optional.ofNullable(day.danger()).map(danger -> danger.dark().file()),
                Optional.ofNullable(day.front()).map(Picture::file))
            .flatMap(Optional::stream);
    return Stream.concat(others, crafts);
  }

  /**
   * Checks what the server and the page rely on, so a mistake shows when the voyage is loaded and
   * not on the day itself. Messages name the day by number, never its country.
   *
   * @param hasPicture whether the file is there
   * @throws IllegalArgumentException for the first thing that is wrong
   */
  void check(CountryData countries, Predicate<String> hasPicture) {
    require(start != null, "it has no start");
    require(days != null && !days.isEmpty(), "it has no days");
    require(length >= days.size(), "its length is less than its days");
    require(departure != null && departure.rest() != null, "it has no departure");
    if (departure.picture() != null) {
      checkPicture("the departure", departure.picture(), hasPicture);
    }
    if (departure.ink() != null) {
      checkPicture("the departure in ink", departure.ink(), hasPicture);
    }
    checkRide("the departure", departure.rest().ride());

    Set<String> visited = new HashSet<>();
    for (int i = 0; i < days.size(); i++) {
      Day day = days.get(i);
      String which = "day " + (i + 1);
      require(isCountry(countries, day.countryId()), which + " is no country");
      require(visited.add(day.countryId()), which + " is a country visited before");
      require(day.name() != null && !day.name().isBlank(), which + " has no name");
      require(day.width() > 0, which + " has no width");
      checkPicture(which, day.picture(), hasPicture);
      if (day.ink() != null) checkPicture(which + " in ink", day.ink(), hasPicture);
      if (day.veil() != null) checkPicture(which + "'s veil", day.veil(), hasPicture);
      require(day.stamp() != null && day.stamp().outline() != null, which + " has no stamp");
      require(isPicture(day.stamp().file(), hasPicture), which + "'s stamp isn't there");
      require(day.rest() != null, which + " has no rest");
      checkRide(which, day.rest().ride());
      checkCraft(which, day.rest().craft(), day.rest().ride(), hasPicture);
      if (day.left() != null) checkRide(which, day.left().ride());
      require(day.way() != null && !day.way().isEmpty(), which + " has no way");
      day.way().forEach(stretch -> checkStretch(which, stretch, hasPicture));
      require(day.docks() != null, which + " has no list of docks");
      if (day.front() != null) checkPicture(which + "'s front", day.front(), hasPicture);
      if (day.ground() != null) checkGround(which, day.ground());
      require(SCENES.contains(String.valueOf(day.scene())), which + " has no known scene");
      checkPlaces(which, day.places());
      if (day.danger() != null) {
        require(DANGERS.contains(String.valueOf(day.danger().kind())), which + ": what danger?");
        checkPicture(which + "'s danger", day.danger().dark(), hasPicture);
      }
      checkQuestions(which, day, countries);
    }
  }

  /**
   * What a voyage to try out may lack: every day in ink, and a danger on every Sunday and no other
   * day (ADR 0068).
   */
  void checkComplete() {
    for (int i = 0; i < days.size(); i++) {
      require(days.get(i).ink() != null, "day " + (i + 1) + " has no picture in ink");
      boolean sunday = start.plusDays(i).getDayOfWeek() == DayOfWeek.SUNDAY;
      require(
          sunday == (days.get(i).danger() != null),
          "day " + (i + 1) + (sunday ? " is a Sunday without a danger" : " is stormy, no Sunday"));
    }
  }

  private static void checkQuestions(String which, Day day, CountryData countries) {
    List<Question> questions = day.questions();
    require(
        questions != null && questions.size() == QUESTIONS,
        which + " doesn't have " + QUESTIONS + " questions");
    Set<String> asked = new HashSet<>();
    for (int i = 0; i < questions.size(); i++) {
      Question question = questions.get(i);
      String here = which + ", question " + (i + 1);
      require(
          question.modeId() != null && GameModes.offers(question.modeId(), question.method()),
          here + " isn't a game's");
      require(isCountry(countries, question.targetId()), here + " asks about no country");
      require(asked.add(question.targetId()), here + " asks about a country asked before");
      if (GameModes.PICK.equals(question.method())) {
        List<String> options = question.options();
        require(
            options != null
                && options.size() == OPTIONS
                && Set.copyOf(options).size() == OPTIONS
                && options.contains(question.targetId())
                && options.stream().allMatch(countries::exists),
            here + " has no four options with the right one");
      } else {
        require(question.options() == null, here + " has options, but isn't picked");
      }
      boolean typed = day.danger() != null || i >= QUESTIONS - TYPED_AT_LEAST;
      require(!typed || GameModes.TYPE.equals(question.method()), here + " isn't typed");
    }
    require(
        questions.getLast().targetId().equals(day.countryId()),
        which + "'s last question isn't about its country");
  }

  private static boolean isCountry(CountryData countries, String id) {
    return id != null && countries.exists(id) && !countries.isTerritory(id);
  }

  private static void checkRide(String which, String ride) {
    require(ride == null || RIDES.contains(ride), which + " has an unknown ride");
  }

  private static void checkStretch(String which, Stretch stretch, Predicate<String> hasPicture) {
    checkRide(which, stretch.ride());
    require(stretch.pace() == null || stretch.pace() > 0, which + " has a walk without a pace");
    checkCraft(which, stretch.craft(), stretch.ride(), hasPicture);
    if (stretch.pack() == null) return;
    require(!stretch.pack().isEmpty(), which + " has a pack with nothing in it");
    for (Pack pack : stretch.pack()) {
      require(pack != null && pack.craft() != null, which + " has a pack without a craft");
      require("pack".equals(pack.craft().kind()), which + " has a pack that isn't one");
      checkPicturesOf(which, pack.craft(), hasPicture);
    }
  }

  private static void checkCraft(
      String which, Craft craft, String ride, Predicate<String> hasPicture) {
    if (craft == null) return;
    require(CRAFTS.contains(String.valueOf(craft.kind())), which + " has an unknown craft");
    require(ride == null, which + " has a ride and a craft at once");
    checkPicturesOf(which, craft, hasPicture);
  }

  private static void checkPicturesOf(String which, Craft craft, Predicate<String> hasPicture) {
    require(
        craft.reef() == null || "submarine".equals(craft.kind()),
        which + " has a reef without a submarine");
    if (craft.reef() != null) checkPicture(which + "'s reef", craft.reef(), hasPicture);
    require(
        isPicture(craft.picture(), hasPicture) && isPicture(craft.crew(), hasPicture),
        which + "'s craft isn't there");
  }

  private static void checkGround(String which, List<List<Integer>> ground) {
    for (int i = 0; i < ground.size(); i++) {
      List<Integer> point = ground.get(i);
      require(
          point != null && point.size() == 2 && !point.contains(null),
          which + "'s ground has a point without a place");
      require(
          i == 0 || ground.get(i - 1).getFirst() < point.getFirst(),
          which + "'s ground doesn't go from left to right");
    }
  }

  private static void checkPlaces(String which, Places places) {
    if (places.landmark() != null) checkPlace(which + "'s landmark", places.landmark());
    if (places.seas() != null) places.seas().forEach(sea -> checkPlace(which + "'s sea", sea));
  }

  private static void checkPlace(String which, Place place) {
    require(
        place != null
            && place.name() != null
            && !place.name().isBlank()
            && place.at() != null
            && place.at().size() == 2
            && !place.at().contains(null),
        which + " has no name or place");
  }

  private static void checkPicture(String which, Picture picture, Predicate<String> hasPicture) {
    require(
        picture != null && picture.width() > 0 && isPicture(picture.file(), hasPicture),
        which + ": its picture isn't there");
  }

  private static boolean isPicture(String file, Predicate<String> hasPicture) {
    return file != null && PICTURE_NAME.matcher(file).matches() && hasPicture.test(file);
  }

  private static void require(boolean fine, String problem) {
    if (!fine) throw new IllegalArgumentException("The voyage can't be used: " + problem);
  }
}
