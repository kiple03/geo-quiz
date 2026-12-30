package io.github.kiple03.geoquiz.voyage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.json.JsonMapper;

/**
 * A made-up voyage of twelve days from Friday 1 January 2027, a day 1000 px wide, as its {@code
 * voyage.json}. Its Sundays are the 3rd and the 10th. On the 5th and the 6th there is a balloon, on
 * the 7th a submarine and a yak in front of the crew, and the 8th ends on yaks.
 */
final class TestVoyage {

  static final LocalDate START = LocalDate.of(2027, 1, 1);

  static final List<String> COUNTRIES =
      List.of("NOR", "GBR", "IRL", "ISL", "CAN", "USA", "BHS", "CUB", "JAM", "HTI", "DOM", "MAR");

  /** The nine asked every day before the day's own. */
  static final List<String> ASKED =
      List.of("FRA", "DEU", "ESP", "ITA", "POL", "KEN", "EGY", "BRA", "CHN");

  private TestVoyage() {}

  static boolean isStormy(int index) {
    return START.plusDays(index).getDayOfWeek() == DayOfWeek.SUNDAY;
  }

  private static boolean hasBalloon(int index) {
    return index == 4 || index == 5;
  }

  /** Whether the question is typed: the last two, and all on a Sunday. */
  static boolean isTyped(int index, int question) {
    return isStormy(index) || question >= 8;
  }

  /** Changeable, so a test can break it. */
  static Map<String, Object> json() {
    List<Map<String, Object>> days = new ArrayList<>();
    for (int i = 0; i < COUNTRIES.size(); i++) days.add(day(i));
    Map<String, Object> voyage = new HashMap<>();
    voyage.put("start", START.toString());
    voyage.put("length", 197);
    voyage.put(
        "departure",
        Map.of(
            "width",
            500,
            "picture",
            picture("departure", 0),
            "ink",
            picture("departure-ink", 0),
            "rest",
            Map.of("ride", "boat", "at", 200),
            "mist",
            450));
    voyage.put("days", days);
    return voyage;
  }

  private static Map<String, Object> picture(String name, int from) {
    return Map.of("file", name + ".webp", "from", from, "width", 1002);
  }

  private static Map<String, Object> craft(String kind, String day) {
    return Map.of("kind", kind, "picture", day + "-balloon.webp", "crew", day + "-crew.webp");
  }

  private static Map<String, Object> day(int index) {
    String name = "day-" + (index + 1);
    Map<String, Object> day = new HashMap<>();
    day.put("countryId", COUNTRIES.get(index));
    day.put("name", "Country " + (index + 1));
    day.put("width", 1000);
    day.put("picture", picture(name, 0));
    day.put("ink", picture(name + "-ink", -10));
    if (index > 0) day.put("veil", picture(name + "-veil", -300));
    day.put(
        "stamp",
        Map.of("file", name + "-stamp.webp", "width", 40, "outline", List.of(List.of(0.5, 0.5))));
    day.put("rest", Map.of("ride", "boat", "at", 600));
    day.put("mist", 900);
    day.put("left", Map.of("ride", "camels", "at", -100));
    day.put("way", List.of(Map.of("ride", "boat", "from", -400, "to", 600, "ashore", 650)));
    if (hasBalloon(index)) {
      Map<String, Object> craft =
          Map.of(
              "kind",
              "balloon",
              "picture",
              name + "-balloon.webp",
              "crew",
              name + "-crew.webp",
              "tunnel",
              Map.of("from", -300, "to", -200));
      day.put(
          "way",
          List.of(
              Map.of("ride", "boat", "from", -400, "to", -350),
              Map.of("craft", craft, "from", -300, "to", 100),
              Map.of("from", 600, "to", 600, "pace", 150)));
      day.put("front", picture(name + "-front", -200));
      day.put("ground", List.of(List.of(-300, 700), List.of(100, 667)));
    }
    if (index == 6) {
      Map<String, Object> submarine = new HashMap<>(craft("submarine", name));
      submarine.put("reef", picture(name + "-reef", -250));
      day.put(
          "way",
          List.of(
              Map.of("craft", submarine, "from", -300, "to", 100),
              Map.of(
                  "from",
                  600,
                  "to",
                  600,
                  "pack",
                  List.of(Map.of("craft", craft("pack", name), "from", 200, "to", 700)))));
    }
    if (index == 7) {
      Map<String, Object> yaks = craft("yaks", name);
      day.put("way", List.of(Map.of("craft", yaks, "from", -300, "to", 600)));
      day.put("rest", Map.of("craft", yaks, "at", 600));
    }
    day.put("docks", List.of(Map.of("from", 610, "to", 700, "shore", "right")));
    day.put("scene", "sea");
    day.put("places", Map.of("seas", List.of()));
    if (isStormy(index)) {
      day.put(
          "danger",
          Map.of("kind", "sea", "from", -300, "dark", picture(name + "-dark", -500), "water", 50));
    }
    List<Map<String, Object>> questions = new ArrayList<>();
    for (int q = 0; q < 10; q++) {
      String target = q < 9 ? ASKED.get(q) : COUNTRIES.get(index);
      Map<String, Object> question = new HashMap<>();
      question.put("targetId", target);
      question.put("modeId", q % 2 == 0 ? "capital" : "map-click");
      if (isTyped(index, q)) {
        question.put("method", "type");
      } else if (q % 2 == 0) {
        question.put("method", "pick");
        question.put("options", List.of("SWE", target, "FIN", "DNK"));
      } else {
        question.put("method", "click");
      }
      questions.add(question);
    }
    day.put("questions", questions);
    return day;
  }

  /** Writes it with a file for every picture. */
  static void write(Path dir, Map<String, Object> voyage) throws IOException {
    Path pictures = Files.createDirectories(dir.resolve("pictures"));
    Files.writeString(pictures.resolve("departure.webp"), "departure");
    Files.writeString(pictures.resolve("departure-ink.webp"), "departure-ink");
    for (int i = 1; i <= COUNTRIES.size(); i++) {
      for (String kind :
          List.of("", "-ink", "-veil", "-stamp", "-dark", "-balloon", "-crew", "-front", "-reef")) {
        String name = "day-" + i + kind;
        Files.writeString(pictures.resolve(name + ".webp"), name);
      }
    }
    Files.writeString(
        dir.resolve("voyage.json"), JsonMapper.builder().build().writeValueAsString(voyage));
  }
}
