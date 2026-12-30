package io.github.kiple03.geoquiz.voyage;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.stats.DailyCounts;
import java.io.IOException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** The Daily voyage over HTTP (ADR 0068), with the made-up {@link TestVoyage}. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import({TestcontainersConfiguration.class, VoyageApiTests.MovableClock.class})
class VoyageApiTests {

  /** The server's time, which a test sets. */
  private static volatile Instant now = Instant.parse("2027-01-01T11:00:00Z");

  @TestConfiguration
  static class MovableClock {
    @Bean
    @Primary
    Clock testClock() {
      return new Clock() {
        @Override
        public ZoneId getZone() {
          return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
          throw new UnsupportedOperationException();
        }

        @Override
        public Instant instant() {
          return now;
        }
      };
    }
  }

  @TempDir static Path dir;

  @DynamicPropertySource
  static void voyage(DynamicPropertyRegistry registry) throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    registry.add("geoquiz.voyage.dir", dir::toString);
  }

  @LocalServerPort private int port;
  @Autowired private JdbcClient jdbc;
  @Autowired private DailyCounts counts;

  private BrowserClient player;

  @BeforeEach
  void start() {
    jdbc.sql("DELETE FROM voyage_rounds").update();
    noonOn(1);
    player = newPlayer("v" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
  }

  private static void noonOn(int january) {
    now = Instant.parse("2027-01-%02dT11:00:00Z".formatted(january));
  }

  private BrowserClient newPlayer(String name) {
    BrowserClient browser = new BrowserClient(port);
    browser.register(name, "correct horse");
    return browser;
  }

  private BrowserClient guest() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session");
    return browser;
  }

  /** The round of a day in January, a second a question, the first {@code wrong} answered wrong. */
  private static Map<String, Object> round(int january, int wrong) {
    Instant start = now.minusSeconds(60);
    int day = january - 1;
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int q = 0; q < 10; q++) {
      String target = q < 9 ? TestVoyage.ASKED.get(q) : TestVoyage.COUNTRIES.get(day);
      Map<String, Object> answer = new HashMap<>();
      answer.put("targetId", target);
      answer.put("answer", q < wrong ? "SWE" : target);
      if (TestVoyage.isTyped(day, q)) answer.put("typed", "some name");
      answer.put("askedAt", start.plusSeconds(q).toString());
      answer.put("answeredAt", start.plusSeconds(q + 1).toString());
      answers.add(answer);
    }
    Map<String, Object> body = new HashMap<>();
    body.put("date", LocalDate.of(2027, 1, january).toString());
    body.put("startedAt", start.toString());
    body.put("finishedAt", start.plusSeconds(10).toString());
    body.put("answers", answers);
    return body;
  }

  private JsonNode finish(BrowserClient browser, int january, int wrong) {
    noonOn(january);
    Response response = browser.post("/api/voyage/round", round(january, wrong));
    assertThat(response.status()).as(response.body()).isEqualTo(200);
    return response.json();
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> answers(Map<String, Object> round) {
    return (List<Map<String, Object>>) round.get("answers");
  }

  @Test
  void theFirstDaySetsOutFromTheDeparture() {
    JsonNode voyage = player.get("/api/voyage").json();
    assertThat(voyage.at("/date").asString()).isEqualTo("2027-01-01");
    assertThat(voyage.at("/start").asString()).isEqualTo("2027-01-01");
    assertThat(voyage.at("/length").asInt()).isEqualTo(197);
    assertThat(voyage.at("/days")).isEmpty();
    assertThat(voyage.at("/before/0/url").asString())
        .isEqualTo("/api/voyage/pictures/departure.webp");
    assertThat(voyage.at("/beforeInk").isNull()).isTrue();
    assertThat(voyage.at("/rest/at").asInt()).isEqualTo(200);
    assertThat(voyage.at("/mist").asInt()).isEqualTo(450);
    assertThat(voyage.at("/streak").asInt()).isZero();
    assertThat(voyage.at("/arrival").isNull()).isTrue();
    // Midnight in Oslo.
    assertThat(voyage.at("/nextAt").asString()).isEqualTo("2027-01-01T23:00:00Z");
  }

  @Test
  void tellsNothingOfTheDayUntilItsRoundIsDone() {
    noonOn(3);
    // A stormy one, which has more to give away.
    String before = player.get("/api/voyage").body();
    assertThat(before).contains("day-3-dark.webp");
    assertThat(before)
        .doesNotContain("day-3.webp", "Country 3", "IRL", "day-3-stamp", "day-3-veil", "scene");

    assertThat(finish(player, 3, 0).toString())
        .contains("day-3.webp", "Country 3", "IRL", "day-3-stamp", "\"scene\":\"sea\"");
    assertThat(player.get("/api/voyage").body()).contains("day-3.webp");
    // Its own px, after the departure and two countries.
    JsonNode veil = player.get("/api/voyage").json().at("/arrival/day/veil");
    assertThat(veil.at("/url").asString()).endsWith("day-3-veil.webp");
    assertThat(veil.at("/from").asInt()).isEqualTo(2200);
  }

  @Test
  void givesTheSameTenQuestionsToEveryone() {
    Response round = guest().get("/api/voyage/round");
    assertThat(round.body()).isEqualTo(player.get("/api/voyage/round").body());
    JsonNode body = round.json();
    assertThat(body.at("/questions")).hasSize(10);
    assertThat(body.at("/questions/9/targetId").asString()).isEqualTo("NOR");
    assertThat(body.at("/questions/0/options")).hasSize(4);
    assertThat(body.at("/questions/1").has("options")).isFalse();
    // An hour after midnight.
    assertThat(body.at("/until").asString()).isEqualTo("2027-01-02T00:00:00Z");
  }

  @Test
  void savesTheRoundOnceADay() {
    JsonNode arrival = finish(player, 1, 2).at("/arrival");
    assertThat(arrival.at("/score").asInt()).isEqualTo(8);
    assertThat(arrival.at("/durationMs").asLong()).isEqualTo(10_000);
    assertThat(arrival.at("/streak").asInt()).isEqualTo(1);
    assertThat(arrival.at("/answers/0/correct").asBoolean()).isFalse();
    assertThat(arrival.at("/answers/9/targetId").asString()).isEqualTo("NOR");
    // On the painting: after the departure's 500 px.
    assertThat(arrival.at("/day/picture/from").asInt()).isEqualTo(500);
    assertThat(arrival.at("/way/0/from").asInt()).isEqualTo(100);
    assertThat(arrival.at("/way/0/ashore").asInt()).isEqualTo(1150);

    // Better the second time: the first counts.
    assertThat(finish(player, 1, 0).at("/arrival/score").asInt()).isEqualTo(8);
    assertThat(player.get("/api/voyage").json().at("/arrival/score").asInt()).isEqualTo(8);
    assertThat(jdbc.sql("SELECT count(*) FROM voyage_answers").query(Integer.class).single())
        .isEqualTo(10);
  }

  @Test
  void showsMissedDaysAndCountsTheStreakAnew() {
    finish(player, 1, 0);
    finish(player, 2, 0);
    noonOn(5);
    JsonNode voyage = player.get("/api/voyage").json();
    assertThat(voyage.at("/streak").asInt()).isZero();
    assertThat(voyage.at("/days")).hasSize(4);
    assertThat(voyage.at("/days/1/stamp/url").asString()).endsWith("day-2-stamp.webp");
    assertThat(voyage.at("/days/1/ink").isNull()).isTrue();
    assertThat(voyage.at("/days/0/veil").isNull()).isTrue();
    assertThat(voyage.at("/days/1/veil/url").asString()).endsWith("day-2-veil.webp");
    assertThat(voyage.at("/days/3/veil").isNull()).isTrue();
    assertThat(voyage.at("/days/3/missed").asBoolean()).isTrue();
    assertThat(voyage.at("/days/3/stamp/url").asString()).endsWith("day-4-stamp.webp");
    assertThat(voyage.at("/days/3/ink/url").asString()).endsWith("day-4-ink.webp");
    // What the crew left in days 1 and 2 only.
    assertThat(voyage.at("/left")).hasSize(2);
  }

  @Test
  void aBalloonComesWithItsDayAndIsLeftWhereItLanded() {
    noonOn(5);
    assertThat(player.get("/api/voyage").body()).doesNotContain("balloon", "front", "ground");

    JsonNode arrival = finish(player, 5, 0).at("/arrival");
    // Its own px, after the departure and four countries.
    JsonNode flight = arrival.at("/way/1");
    assertThat(flight.at("/ride").isNull()).isTrue();
    assertThat(flight.at("/craft/kind").asString()).isEqualTo("balloon");
    assertThat(flight.at("/craft/url").asString())
        .isEqualTo("/api/voyage/pictures/day-5-balloon.webp");
    assertThat(flight.at("/craft/crewUrl").asString())
        .isEqualTo("/api/voyage/pictures/day-5-crew.webp");
    assertThat(flight.at("/craft/tunnel/from").asInt()).isEqualTo(4200);
    assertThat(flight.at("/to").asInt()).isEqualTo(4600);
    assertThat(arrival.at("/way/2/pace").asInt()).isEqualTo(150);
    assertThat(arrival.at("/front/from").asInt()).isEqualTo(4300);
    assertThat(arrival.at("/ground/0/0").asInt()).isEqualTo(4200);
    assertThat(arrival.at("/ground/0/1").asInt()).isEqualTo(700);

    noonOn(6);
    JsonNode left = player.get("/api/voyage").json().at("/left");
    assertThat(left).hasSize(2);
    assertThat(left.at("/0/craft").isMissingNode()).isTrue();
    assertThat(left.at("/1/ride").isNull()).isTrue();
    assertThat(left.at("/1/craft/kind").asString()).isEqualTo("balloon");
    assertThat(left.at("/1/at").asInt()).isEqualTo(4600);
  }

  @Test
  void aSubmarineHasItsReefAndAYakWalksInFront() {
    noonOn(7);
    JsonNode way = finish(player, 7, 0).at("/arrival/way");
    assertThat(way.at("/0/craft/reef/url").asString())
        .isEqualTo("/api/voyage/pictures/day-7-reef.webp");
    // Its own px, after the departure and six countries.
    assertThat(way.at("/0/craft/reef/from").asInt()).isEqualTo(6250);
    assertThat(way.at("/1/ride").isNull()).isTrue();
    assertThat(way.at("/1/pack/0/craft/kind").asString()).isEqualTo("pack");
    assertThat(way.at("/1/pack/0/from").asInt()).isEqualTo(6700);
    assertThat(way.at("/1/pack/0/to").asInt()).isEqualTo(7200);

    noonOn(8);
    JsonNode left = player.get("/api/voyage").json().at("/left");
    assertThat(left).hasSize(3);
    assertThat(left.at("/1/craft/kind").asString()).isEqualTo("submarine");
    assertThat(left.at("/2/craft/kind").asString()).isEqualTo("pack");
    assertThat(left.at("/2/at").asInt()).isEqualTo(7200);
  }

  @Test
  void theCrewSitsOnItsYaksTheDayAfterToo() {
    noonOn(8);
    finish(player, 8, 0);
    noonOn(9);
    JsonNode voyage = player.get("/api/voyage").json();
    assertThat(voyage.at("/rest/ride").isNull()).isTrue();
    assertThat(voyage.at("/rest/craft/kind").asString()).isEqualTo("yaks");
    assertThat(voyage.at("/rest/craft/url").asString())
        .isEqualTo("/api/voyage/pictures/day-8-balloon.webp");
    // Not there twice.
    assertThat(voyage.at("/left").toString()).doesNotContain("yaks");
  }

  @Test
  void aSundayGivesADayOffThatIsUsedByItself() {
    JsonNode sunday = finish(player, 3, 0);
    assertThat(sunday.at("/danger/kind").asString()).isEqualTo("sea");
    assertThat(sunday.at("/daysOff").asInt()).isZero();
    assertThat(sunday.at("/arrival/daysOff").asInt()).isEqualTo(1);

    noonOn(5);
    JsonNode back = player.get("/api/voyage").json();
    assertThat(back.at("/dayOffUsed").asBoolean()).isTrue();
    assertThat(back.at("/daysOff").asInt()).isZero();
    assertThat(back.at("/days/3/dayOff").asBoolean()).isTrue();
    assertThat(back.at("/streak").asInt()).isEqualTo(1);
    assertThat(finish(player, 5, 0).at("/arrival/streak").asInt()).isEqualTo(2);
  }

  @Test
  void aNewPlayersJournalHasTheDaysBeforeThemAsEarlyOnes() {
    noonOn(6);
    JsonNode voyage = player.get("/api/voyage").json();
    assertThat(voyage.at("/start").asString()).isEqualTo("2027-01-01");
    assertThat(voyage.at("/length").asInt()).isEqualTo(197);
    assertThat(voyage.at("/days")).hasSize(5);
    assertThat(voyage.at("/days"))
        .allSatisfy(day -> {
          assertThat(day.at("/early").asBoolean()).isTrue();
          assertThat(day.at("/missed").asBoolean()).isTrue();
          assertThat(day.at("/ink/url").isMissingNode()).isFalse();
          assertThat(day.at("/stamp/url").isMissingNode()).isFalse();
        });
    assertThat(voyage.at("/left")).isEmpty();
    // Nor were they there when it set out.
    assertThat(voyage.at("/beforeInk/url").asString())
        .isEqualTo("/api/voyage/pictures/departure-ink.webp");
    finish(player, 6, 0);

    // A day missed after that is no early one.
    noonOn(8);
    JsonNode later = player.get("/api/voyage").json();
    assertThat(later.at("/days/4/early").asBoolean()).isTrue();
    assertThat(later.at("/days/5/early").asBoolean()).isFalse();
    assertThat(later.at("/days/6/missed").asBoolean()).isTrue();
    assertThat(later.at("/days/6/early").asBoolean()).isFalse();
  }

  @Test
  void aRoundCanBeFinishedUntilOneTheNextNight() {
    // 00:30 in Oslo on the 2nd. By a device whose clock is fast it began after midnight.
    now = Instant.parse("2027-01-01T23:30:00Z");
    Map<String, Object> late = round(1, 0);
    JsonNode voyage = player.post("/api/voyage/round", late).json();
    assertThat(voyage.at("/date").asString()).isEqualTo("2027-01-01");
    assertThat(voyage.at("/arrival/day/countryId").asString()).isEqualTo("NOR");
    assertThat(voyage.at("/nextAt").asString()).isEqualTo("2027-01-01T23:00:00Z");
    assertThat(player.get("/api/voyage").json().at("/streak").asInt()).isEqualTo(1);
    // Who was there on the first day sees the departure as it was.
    assertThat(player.get("/api/voyage").json().at("/beforeInk").isNull()).isTrue();

    now = Instant.parse("2027-01-02T00:00:00Z");
    assertThat(
            newPlayer("late" + UUID.randomUUID().toString().substring(0, 8))
                .post("/api/voyage/round", late)
                .status())
        .isEqualTo(400);
  }

  @Test
  void refusesARoundThatIsNotTheDays() {
    Map<String, Object> other = round(1, 0);
    answers(other).get(3).put("targetId", "SWE");
    assertThat(player.post("/api/voyage/round", other).json().at("/errors").toString())
        .contains("answers[3].targetId");

    Map<String, Object> notOffered = round(1, 0);
    answers(notOffered).getFirst().put("answer", "BRA");
    assertThat(player.post("/api/voyage/round", notOffered).json().at("/errors").toString())
        .contains("answers[0].answer");

    Map<String, Object> tooFew = round(1, 0);
    answers(tooFew).removeLast();
    assertThat(player.post("/api/voyage/round", tooFew).status()).isEqualTo(400);

    Map<String, Object> tomorrows = round(2, 0);
    assertThat(player.post("/api/voyage/round", tomorrows).status()).isEqualTo(400);

    // The first and last dates there are, which no sum with days or the database can take.
    for (LocalDate date : List.of(LocalDate.MIN, LocalDate.MAX)) {
      Map<String, Object> odd = round(1, 0);
      odd.put("date", date.toString());
      assertThat(player.post("/api/voyage/round", odd).json().at("/errors").toString())
          .contains("date");
      assertThat(guest().post("/api/voyage/round", odd).status()).isEqualTo(400);
    }
    assertThat(jdbc.sql("SELECT count(*) FROM voyage_rounds").query(Integer.class).single())
        .isZero();
  }

  @Test
  void aLoggedOutPlayersRoundIsCountedOnce() {
    counts.save();
    jdbc.sql("DELETE FROM daily_counts").update();
    finish(player, 1, 0);
    BrowserClient guest = guest();
    finish(guest, 1, 1);
    assertThat(guest.post("/api/voyage/round?again=true", round(1, 1)).status()).isEqualTo(200);
    counts.save();
    assertThat(
            jdbc.sql("SELECT day || ' ' || what || ' ' || count FROM daily_counts")
                .query(String.class)
                .list())
        .containsExactly("2027-01-01 logged-out:daily-voyage 1");
  }

  @Test
  void aLoggedOutPlayerArrivesTooButNothingIsStored() {
    BrowserClient better = newPlayer("best" + UUID.randomUUID().toString().substring(0, 8));
    finish(better, 1, 0);
    finish(player, 1, 3);

    BrowserClient guest = guest();
    JsonNode voyage = finish(guest, 1, 1);
    assertThat(voyage.at("/arrival/streak").asInt()).isEqualTo(1);
    assertThat(voyage.at("/board")).hasSize(3);
    assertThat(voyage.at("/board/1/username").isNull()).isTrue();
    assertThat(voyage.at("/board/1/rank").asInt()).isEqualTo(2);
    assertThat(voyage.at("/board/1/you").asBoolean()).isTrue();
    assertThat(voyage.at("/board/2/rank").asInt()).isEqualTo(3);
    assertThat(guest.get("/api/voyage").json().at("/arrival").isNull()).isTrue();
    assertThat(jdbc.sql("SELECT count(*) FROM voyage_rounds").query(Integer.class).single())
        .isEqualTo(2);
  }

  @Test
  void theBoardIsTheDaysAndLeavesOutHiddenPlayers() {
    String name = "hid" + UUID.randomUUID().toString().substring(0, 8);
    BrowserClient hidden = newPlayer(name);
    finish(hidden, 1, 0);
    jdbc.sql("UPDATE users SET hidden_from_leaderboards = true WHERE username = :name")
        .param("name", name)
        .update();
    JsonNode board = finish(player, 1, 1).at("/board");
    assertThat(board).hasSize(1);
    assertThat(board.at("/0/rank").asInt()).isEqualTo(1);
    // Nothing tells them.
    assertThat(hidden.get("/api/voyage").json().at("/board/0/you").asBoolean()).isTrue();

    noonOn(2);
    assertThat(player.get("/api/voyage").json().at("/board")).isEmpty();
  }

  @Test
  void answersCountForTheGlobeInTheirOwnGame() {
    finish(player, 1, 1);
    JsonNode once = player.get("/api/progress/mine").json();
    // The first, asked as a capital, was wrong; the second was found on the map.
    assertThat(once.at("/capitals/spotted").toString()).doesNotContain("FRA").contains("ESP");
    assertThat(once.at("/countries/spotted").toString()).contains("DEU", "NOR");
    finish(player, 2, 1);
    assertThat(player.get("/api/progress/mine").json().at("/countries/discovered").toString())
        .contains("DEU");
  }

  @Test
  void picturesAreKeptByTheBrowserAndOnlyThereOnceTheirDayBegins() {
    Response open = guest().get("/api/voyage/pictures/day-1.webp");
    assertThat(open.status()).isEqualTo(200);
    assertThat(open.raw().headers().firstValue("Content-Type")).contains("image/webp");
    assertThat(open.raw().headers().firstValue("Cache-Control").orElseThrow())
        .contains("immutable");
    Response early = guest().get("/api/voyage/pictures/day-2.webp");
    assertThat(early.status()).isEqualTo(404);
    assertThat(early.raw().headers().firstValue("Cache-Control").orElseThrow())
        .contains("no-store");
  }

  @Test
  void saysSoWhenThereIsNoVoyage() {
    now = Instant.parse("2026-12-31T11:00:00Z");
    assertThat(player.get("/api/voyage").status()).isEqualTo(404);
    noonOn(13);
    assertThat(player.get("/api/voyage").status()).isEqualTo(404);
    assertThat(player.get("/api/voyage/round").status()).isEqualTo(404);
  }

  @Test
  void deletingTheAccountDeletesItsVoyage() {
    finish(player, 1, 0);
    assertThat(player.post("/api/account/delete", Map.of("password", "correct horse")).status())
        .isEqualTo(204);
    assertThat(jdbc.sql("SELECT count(*) FROM voyage_rounds").query(Integer.class).single())
        .isZero();
  }
}
