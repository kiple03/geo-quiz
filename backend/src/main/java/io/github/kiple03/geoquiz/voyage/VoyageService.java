package io.github.kiple03.geoquiz.voyage;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.round.AnswerChecks;
import io.github.kiple03.geoquiz.round.AnswerRequest;
import io.github.kiple03.geoquiz.round.GameModes;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Day;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Dock;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Pack;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Picture;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Question;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Stop;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Stretch;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Tunnel;
import io.github.kiple03.geoquiz.voyage.VoyageViews.AnswerView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.ArrivalView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.CraftView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.DangerView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.DayView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.Entry;
import io.github.kiple03.geoquiz.voyage.VoyageViews.FinishRequest;
import io.github.kiple03.geoquiz.voyage.VoyageViews.PackView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.PictureView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.RoundView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.StampView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.StopView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.StretchView;
import io.github.kiple03.geoquiz.voyage.VoyageViews.VoyageView;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.SortedSet;
import java.util.TreeSet;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Daily voyage as a player sees it (ADR 0068): the days behind them, their streak and the day's
 * board, worked out from the rounds they finished, and today's country only once its round is done.
 * The player is the account id from the session (ADR 0016), or null when logged out.
 */
@Service
class VoyageService {

  /** A round started before midnight can be finished this long after it. */
  static final Duration GRACE = Duration.ofHours(1);

  /** How many entries the board shows, and the player's own. */
  static final int TOP = 20;

  /** A faster round counts for the voyage, but isn't ranked (as on the other boards, ADR 0014). */
  static final Duration MIN_TIME = Duration.ofMillis(500).multipliedBy(VoyagePack.QUESTIONS);

  private final VoyagePacks packs;
  private final AnswerChecks checks;
  private final JdbcClient jdbc;
  private final Clock clock;

  VoyageService(VoyagePacks packs, AnswerChecks checks, JdbcClient jdbc, Clock clock) {
    this.packs = packs;
    this.checks = checks;
    this.jdbc = jdbc;
    this.clock = clock;
  }

  /** A finished round, saved or not. */
  private record Result(int score, long durationMs, List<AnswerView> answers) {}

  VoyageView today(Long userId) {
    VoyagePack pack = pack();
    LocalDate today = packs.today();
    Day day = pack.on(today).orElseThrow(NoVoyageException::new);
    Result result = userId == null ? null : saved(userId, today).orElse(null);
    return view(pack, today, day, userId, result);
  }

  RoundView round() {
    LocalDate today = packs.today();
    Day day = pack().on(today).orElseThrow(NoVoyageException::new);
    return new RoundView(today, endOf(today).plus(GRACE), day.questions());
  }

  /**
   * Checks the round and saves it for a logged-in player, unless they finished that day before.
   *
   * @throws InvalidFieldsException if it isn't that day's round, or the day is over
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  @Transactional
  VoyageView finish(Long userId, FinishRequest round) {
    VoyagePack pack = pack();
    LocalDate date = round.date();
    // Asked first: a repeat, e.g. after an answer that got lost, is fine at any time.
    if (userId != null && !date.isBefore(pack.start()) && !date.isAfter(packs.today())) {
      Optional<Result> before = saved(userId, date);
      if (before.isPresent()) {
        Day day = pack.on(date).orElseThrow(NoVoyageException::new);
        return view(pack, date, day, userId, before.get());
      }
    }
    requireOpen(round);
    Day day = pack.on(date).orElseThrow(NoVoyageException::new);
    requireRight(day, round);

    List<AnswerView> answers = new ArrayList<>();
    for (int i = 0; i < round.answers().size(); i++) {
      Question question = day.questions().get(i);
      answers.add(
          new AnswerView(
              question.modeId(), question.targetId(), round.answers().get(i).isCorrect()));
    }
    long durationMs =
        round.answers().stream()
            .mapToLong(a -> Duration.between(a.askedAt(), a.answeredAt()).toMillis())
            .sum();
    Result result =
        new Result((int) answers.stream().filter(AnswerView::correct).count(), durationMs, answers);
    if (userId != null && !save(userId, day, round, result)) {
      // Finished twice at once: the first counts.
      result = saved(userId, date).orElseThrow();
    }
    return view(pack, date, day, userId, result);
  }

  private VoyagePack pack() {
    return packs.current().orElseThrow(NoVoyageException::new);
  }

  /** Midnight after the day. */
  private static Instant endOf(LocalDate day) {
    return day.plusDays(1).atStartOfDay(VoyagePacks.ZONE).toInstant();
  }

  /**
   * Only today's round, or yesterday's for an hour. Not by when it was started: that is the
   * device's own clock, and one a little fast would lose a round begun just before midnight. The
   * server gives out a day's questions only on that day.
   */
  private void requireOpen(FinishRequest round) {
    LocalDate date = round.date();
    LocalDate today = packs.today();
    if (date.equals(today)) return;
    if (date.equals(today.minusDays(1)) && clock.instant().isBefore(endOf(date).plus(GRACE)))
      return;
    throw new InvalidFieldsException(Map.of("date", "is not a day that can be finished now"));
  }

  private void requireRight(Day day, FinishRequest round) {
    Map<String, String> problems = new LinkedHashMap<>();
    for (int i = 0; i < round.answers().size(); i++) {
      Question question = day.questions().get(i);
      AnswerRequest answer = round.answers().get(i);
      if (!question.targetId().equals(answer.targetId())) {
        problems.put("answers[" + i + "].targetId", "is not what the day's round asks");
      }
      checks.checkAnswer(i, answer, GameModes.TYPE.equals(question.method()), problems);
      if (question.options() != null
          && answer.answer() != null
          && !question.options().contains(answer.answer())) {
        problems.putIfAbsent("answers[" + i + "].answer", "is not one of the options");
      }
    }
    checks.checkTimes(round.startedAt(), round.finishedAt(), round.answers(), problems);
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
  }

  private Optional<Result> saved(long userId, LocalDate day) {
    record Row(long id, int score, long durationMs) {}
    return jdbc.sql(
            """
            SELECT id, score, duration_ms FROM voyage_rounds WHERE user_id = :userId AND day = :day
            """)
        .param("userId", userId)
        .param("day", day)
        .query(
            (rs, row) -> new Row(rs.getLong("id"), rs.getInt("score"), rs.getLong("duration_ms")))
        .optional()
        .map(row ->
            new Result(
                row.score(),
                row.durationMs(),
                jdbc.sql(
                        """
                        SELECT mode_id, target_id, correct FROM voyage_answers
                        WHERE voyage_round_id = :id ORDER BY position
                        """)
                    .param("id", row.id())
                    .query((rs, i) ->
                        new AnswerView(
                            rs.getString("mode_id"),
                            rs.getString("target_id"),
                            rs.getBoolean("correct")))
                    .list()));
  }

  /** Whether it was saved: not if the player has a round of that day. */
  private boolean save(long userId, Day day, FinishRequest round, Result result) {
    Optional<Long> id;
    try {
      id =
          jdbc.sql(
                  """
                  INSERT INTO voyage_rounds
                      (user_id, day, score, total, duration_ms, started_at, finished_at)
                  VALUES (:userId, :day, :score, :total, :durationMs, :startedAt, :finishedAt)
                  ON CONFLICT (user_id, day) DO NOTHING
                  RETURNING id
                  """)
              .param("userId", userId)
              .param("day", round.date())
              .param("score", result.score())
              .param("total", round.answers().size())
              .param("durationMs", result.durationMs())
              .param("startedAt", utc(round.startedAt()))
              .param("finishedAt", utc(round.finishedAt()))
              .query(Long.class)
              .optional();
    } catch (DataIntegrityViolationException e) {
      throw goneOr(userId, e);
    }
    if (id.isEmpty()) return false;
    for (int i = 0; i < round.answers().size(); i++) {
      Question question = day.questions().get(i);
      AnswerRequest answer = round.answers().get(i);
      jdbc.sql(
              """
              INSERT INTO voyage_answers
                  (voyage_round_id, position, mode_id, answer_method, target_id, answer, typed,
                   correct, asked_at, answered_at)
              VALUES (:id, :position, :modeId, :method, :targetId, :answer, :typed, :correct,
                      :askedAt, :answeredAt)
              """)
          .param("id", id.get())
          .param("position", i)
          .param("modeId", question.modeId())
          .param("method", question.method())
          .param("targetId", question.targetId())
          .param("answer", answer.answer())
          .param("typed", answer.typed())
          .param("correct", answer.isCorrect())
          .param("askedAt", utc(answer.askedAt()))
          .param("answeredAt", utc(answer.answeredAt()))
          .update();
    }
    return true;
  }

  /** The account's id is no user's any more if it was deleted since the session was checked. */
  private RuntimeException goneOr(long userId, DataIntegrityViolationException e) {
    // The failed insert ended the transaction, so its connection can't be asked. The only
    // reference of a voyage round is its account.
    String message = String.valueOf(e.getMostSpecificCause().getMessage());
    return message.contains("voyage_rounds_user_id_fkey") ? new AccountGoneException(userId) : e;
  }

  private static OffsetDateTime utc(Instant time) {
    return OffsetDateTime.ofInstant(time, ZoneOffset.UTC);
  }

  /** The days of this voyage the player finished, up to and with {@code date}. */
  private SortedSet<LocalDate> finished(Long userId, VoyagePack pack, LocalDate date) {
    if (userId == null) return new TreeSet<>();
    return new TreeSet<>(
        jdbc.sql(
                """
                SELECT day FROM voyage_rounds
                WHERE user_id = :userId AND day BETWEEN :start AND :date
                """)
            .param("userId", userId)
            .param("start", pack.start())
            .param("date", date)
            .query(LocalDate.class)
            .list());
  }

  /**
   * @param result the day's, if it is finished
   */
  private VoyageView view(VoyagePack pack, LocalDate date, Day today, Long userId, Result result) {
    SortedSet<LocalDate> finished = finished(userId, pack, date);
    if (result != null) finished.add(date);
    Streaks streaks = Streaks.before(date, finished, pack::isStormy);

    // Everyone's journal has the whole voyage: the days before the player's first are grey.
    LocalDate joined = finished.isEmpty() ? date : finished.first();
    int todayIndex = pack.indexOf(date);

    int at = pack.departure().width();
    List<PictureView> before =
        pack.departure().picture() == null
            ? List.of()
            : List.of(picture(pack.departure().picture(), 0));
    List<DayView> days = new ArrayList<>();
    List<StopView> left = new ArrayList<>();
    for (int i = 0; i < todayIndex; i++) {
      Day day = pack.days().get(i);
      LocalDate on = pack.start().plusDays(i);
      boolean missed = !finished.contains(on);
      boolean dayOff = streaks.saved().contains(on);
      days.add(day(on, day, at, missed, dayOff, on.isBefore(joined)));
      // Nothing of the player's is in the countries they missed.
      if (!missed || dayOff) left.addAll(left(day, at));
      at += day.width();
    }

    int yesterdayFrom = todayIndex == 0 ? 0 : at - pack.days().get(todayIndex - 1).width();
    StopView rest;
    int mist;
    if (todayIndex == 0) {
      rest = stop(pack.departure().rest(), 0);
      mist = pack.departure().mist();
    } else {
      Day yesterday = pack.days().get(todayIndex - 1);
      rest = stop(yesterday.rest(), yesterdayFrom);
      mist = yesterday.mist() + yesterdayFrom;
    }

    Picture inkBefore = pack.departure().ink();
    boolean missedFirst = !days.isEmpty() && days.getFirst().missed();
    return new VoyageView(
        date,
        pack.start(),
        pack.length(),
        before,
        missedFirst && inkBefore != null ? picture(inkBefore, 0) : null,
        days,
        streaks.days(),
        rest,
        left,
        mist,
        danger(today, at),
        streaks.daysOff(),
        streaks.saved().contains(date.minusDays(1)),
        board(date, userId, result),
        result == null ? null : arrival(pack, date, today, at, finished, result),
        endOf(date));
  }

  private static ArrivalView arrival(
      VoyagePack pack,
      LocalDate date,
      Day day,
      int at,
      SortedSet<LocalDate> finished,
      Result result) {
    Streaks after = Streaks.before(date.plusDays(1), finished, pack::isStormy);
    return new ArrivalView(
        day(date, day, at, false, false, false),
        day.way().stream().map(stretch -> stretch(stretch, at)).toList(),
        day.docks().stream()
            .map(dock -> new Dock(dock.from() + at, dock.to() + at, dock.shore()))
            .toList(),
        day.front() == null ? null : picture(day.front(), at),
        day.ground() == null
            ? null
            : day.ground().stream().map(p -> List.of(p.getFirst() + at, p.getLast())).toList(),
        day.mist() + at,
        day.view() == null ? null : day.view() + at,
        after.daysOff(),
        result.answers(),
        result.score(),
        result.durationMs(),
        after.days(),
        day.scene(),
        day.places());
  }

  private static DangerView danger(Day day, int at) {
    VoyagePack.Danger danger = day.danger();
    if (danger == null) return null;
    return new DangerView(
        danger.kind(),
        danger.from() + at,
        picture(danger.dark(), at),
        danger.water() == null ? null : danger.water() + at);
  }

  private static DayView day(
      LocalDate date, Day day, int at, boolean missed, boolean dayOff, boolean early) {
    VoyagePack.Stamp stamp = day.stamp();
    return new DayView(
        date,
        day.countryId(),
        day.name(),
        at,
        picture(day.picture(), at),
        missed && day.ink() != null ? picture(day.ink(), at) : null,
        !missed && day.veil() != null ? picture(day.veil(), at) : null,
        missed,
        dayOff,
        early,
        new StampView(url(stamp.file()), stamp.width(), stamp.outline()));
  }

  private static PictureView picture(Picture picture, int at) {
    return new PictureView(url(picture.file()), picture.from() + at, picture.width());
  }

  private static StopView stop(Stop stop, int at) {
    return new StopView(stop.ride(), craft(stop.craft(), at), stop.at() + at);
  }

  private static StretchView stretch(Stretch stretch, int at) {
    return new StretchView(
        stretch.ride(),
        craft(stretch.craft(), at),
        stretch.from() + at,
        stretch.to() + at,
        moved(stretch.aboard(), at),
        moved(stretch.ashore(), at),
        stretch.pace(),
        stretch.pack() == null
            ? null
            : stretch.pack().stream()
                .map(
                    pack -> new PackView(craft(pack.craft(), at), pack.from() + at, pack.to() + at))
                .toList());
  }

  private static Integer moved(Integer place, int by) {
    return place == null ? null : place + by;
  }

  private static CraftView craft(VoyagePack.Craft craft, int at) {
    if (craft == null) return null;
    Tunnel tunnel = craft.tunnel();
    return new CraftView(
        craft.kind(),
        url(craft.picture()),
        url(craft.crew()),
        tunnel == null ? null : new Tunnel(tunnel.from() + at, tunnel.to() + at),
        craft.reef() == null ? null : picture(craft.reef(), at));
  }

  /**
   * What the crew left on the way of a day: the ride it changed from, a craft where it stopped, and
   * its pack. Not the craft it rests on, which it rides on the day after.
   */
  private static List<StopView> left(Day day, int at) {
    List<StopView> left = new ArrayList<>();
    if (day.left() != null) left.add(stop(day.left(), at));
    for (Stretch stretch : day.way()) {
      boolean rests = day.rest().craft() != null && stretch == day.way().getLast();
      if (stretch.craft() != null && !rests) {
        left.add(new StopView(null, craft(stretch.craft(), at), stretch.to() + at));
      }
      if (stretch.pack() == null) continue;
      for (Pack pack : stretch.pack()) {
        left.add(new StopView(null, craft(pack.craft(), at), pack.to() + at));
      }
    }
    return left;
  }

  private static String url(String file) {
    return "/api/voyage/pictures/" + file;
  }

  /**
   * The day's board: by score, then the time in tenths of a second (as shown), then who saved
   * first. The first {@link #TOP}, and the player's own entry, which a hidden player sees too. A
   * logged-out player who just finished ({@code result} without {@code userId}) gets the place they
   * would have.
   */
  private List<Entry> board(LocalDate day, Long userId, Result result) {
    long me = userId == null ? -1L : userId;
    boolean guest = userId == null && result != null && result.durationMs() >= MIN_TIME.toMillis();
    List<Entry> entries =
        jdbc.sql(
                """
                WITH ranked AS (
                  SELECT v.user_id, u.username, v.score, v.duration_ms,
                         rank() OVER (ORDER BY v.score DESC, round(v.duration_ms / 100.0)) AS rank,
                         row_number() OVER (ORDER BY v.score DESC, round(v.duration_ms / 100.0),
                                                     v.saved_at, v.id) AS place
                  FROM voyage_rounds v JOIN users u ON u.id = v.user_id
                  WHERE v.day = :day AND v.duration_ms >= :minTime
                    AND (NOT u.hidden_from_leaderboards OR u.id = :me)
                )
                SELECT * FROM ranked WHERE place <= :top OR user_id = :me ORDER BY place
                """)
            .param("day", day)
            .param("minTime", MIN_TIME.toMillis())
            .param("me", me)
            .param("top", TOP)
            .query((rs, row) ->
                new Entry(
                    rs.getInt("rank"),
                    rs.getString("username"),
                    rs.getInt("score"),
                    rs.getLong("duration_ms"),
                    rs.getLong("user_id") == me))
            .list();
    return guest ? withGuest(day, entries, result) : entries;
  }

  private List<Entry> withGuest(LocalDate day, List<Entry> entries, Result result) {
    record Ahead(int better, int equal) {}
    Ahead ahead =
        jdbc.sql(
                """
                SELECT count(*) FILTER (WHERE better) AS better,
                       count(*) FILTER (WHERE equal) AS equal
                FROM (
                  SELECT v.score > :score OR (v.score = :score AND t.tenths < t.mine) AS better,
                         v.score = :score AND t.tenths = t.mine AS equal
                  FROM voyage_rounds v JOIN users u ON u.id = v.user_id,
                       LATERAL (SELECT round(v.duration_ms / 100.0) AS tenths,
                                       round(:durationMs / 100.0) AS mine) t
                  WHERE v.day = :day AND v.duration_ms >= :minTime
                    AND NOT u.hidden_from_leaderboards
                ) others
                """)
            .param("score", result.score())
            .param("durationMs", result.durationMs())
            .param("day", day)
            .param("minTime", MIN_TIME.toMillis())
            .query((rs, row) -> new Ahead(rs.getInt("better"), rs.getInt("equal")))
            .single();
    Entry guest = new Entry(ahead.better() + 1, null, result.score(), result.durationMs(), true);
    int place = Math.min(entries.size(), ahead.better() + ahead.equal());
    List<Entry> all = new ArrayList<>(entries.subList(0, place));
    all.add(guest);
    // Those after the guest are one place further down.
    entries.subList(place, entries.size()).stream()
        .map(e -> new Entry(e.rank() + 1, e.username(), e.score(), e.durationMs(), false))
        .forEach(all::add);
    return all;
  }
}
