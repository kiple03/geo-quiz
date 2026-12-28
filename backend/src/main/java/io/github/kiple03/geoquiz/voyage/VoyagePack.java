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
  private static final Set<String> DANGERS = Set.of("sea", "sand", "snow", "rain");
  private static final Set<String> SCENES =
      Set.of("sea", "desert", "grass", "jungle", "mountains", "city", "snow");

  /** A piece of the painting. */
  record Picture(String file, int from, int width) {}

  record Stamp(String file, double width, List<List<Double>> outline) {}

  /** A place with a ride, or with the crew on foot (null). */
  record Stop(String ride, int at) {}

  /**
   * A part of the way.
   *
   * @param ride null on foot, and sent as null: the page tells the two apart by it
   */
  record Stretch(
      String ride,
      int from,
      int to,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer aboard,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer ashore) {
    Stretch movedBy(int by) {
      return new Stretch(ride, from + by, to + by, moved(aboard, by), moved(ashore, by));
    }

    private static Integer moved(Integer at, int by) {
      return at == null ? null : at + by;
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
    return Stream.of(
            Optional.of(day.picture().file()),
            Optional.ofNullable(day.ink()).map(Picture::file),
            Optional.ofNullable(day.veil()).map(Picture::file),
            Optional.of(day.stamp().file()),
            Optional.ofNullable(day.danger()).map(danger -> danger.dark().file()))
        .flatMap(Optional::stream);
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
      if (day.left() != null) checkRide(which, day.left().ride());
      require(day.way() != null && !day.way().isEmpty(), which + " has no way");
      day.way().forEach(stretch -> checkRide(which, stretch.ride()));
      require(day.docks() != null, which + " has no list of docks");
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
