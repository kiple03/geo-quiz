package io.github.kiple03.geoquiz.area;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaBest;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaBoard;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaEntry;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaPlace;
import io.github.kiple03.geoquiz.area.AreaRequests.AreaSummary;
import io.github.kiple03.geoquiz.area.AreaRequests.FoundRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.area.AreaRequests.SaveFindRequest;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService;
import io.github.kiple03.geoquiz.round.AnswerRequest;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.simple.JdbcClient.StatementSpec;
import org.springframework.stereotype.Service;

/**
 * The saved games of "States and counties", bests and the one leaderboard (ADR 0069): finding (ADR
 * 0075), a list per country, by most right, then the time in tenths of a second (as shown), then
 * the first saved. Apart from the countries' rounds, maps, boards and globes. The player is the
 * account id from the session (ADR 0016), never a name.
 */
@Service
class AreaService {

  /** How many games a page of {@link #results} holds. */
  static final int PAGE_SIZE = 20;

  /** How many entries a leaderboard shows. */
  static final int TOP = 20;

  static final String FIND = "find";
  static final String FILL = "fill";

  private final JdbcClient jdbc;
  private final AreaRules rules;
  private final UserRepository users;

  AreaService(JdbcClient jdbc, AreaRules rules, UserRepository users) {
    this.jdbc = jdbc;
    this.rules = rules;
    this.users = users;
  }

  /** The saved game, and whether this call saved it (false: it was saved before). */
  record Saved(AreaSummary result, boolean created) {}

  private static final String COLUMNS =
      """
      client_result_id, country, game, score, total, duration_ms, started_at, finished_at, saved_at
      """;

  /** The player's game with this id, if they saved it before. */
  Optional<AreaSummary> saved(long userId, UUID id) {
    return jdbc.sql(
            "SELECT "
                + COLUMNS
                + " FROM area_results WHERE user_id = :userId AND client_result_id = :id")
        .param("userId", userId)
        .param("id", id)
        .query((rs, row) -> summary(rs))
        .optional();
  }

  /**
   * Checks and saves a round of finding, scored and timed here from its answers.
   *
   * @throws InvalidFieldsException if it breaks {@link AreaRules}
   */
  Saved save(long userId, SaveFindRequest round) {
    refuse(rules.problems(round));
    List<String> right =
        round.answers().stream()
            .filter(AnswerRequest::isCorrect)
            .map(AnswerRequest::targetId)
            .toList();
    long durationMs =
        round.answers().stream()
            .mapToLong(a -> Duration.between(a.askedAt(), a.answeredAt()).toMillis())
            .sum();
    return insert(
        userId,
        round.id(),
        round.country(),
        FIND,
        right,
        round.answers().size(),
        durationMs,
        round.startedAt(),
        round.finishedAt());
  }

  /**
   * Checks and saves a map.
   *
   * @throws InvalidFieldsException if it breaks {@link AreaRules}
   */
  Saved save(long userId, SaveFillRequest game) {
    refuse(rules.problems(game));
    return insert(
        userId,
        game.id(),
        game.country(),
        FILL,
        game.found().stream().map(FoundRequest::id).toList(),
        rules.totalIn(game.country()),
        game.durationMs(),
        game.startedAt(),
        game.finishedAt());
  }

  private static void refuse(Map<String, String> problems) {
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
  }

  /**
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  private Saved insert(
      long userId,
      UUID id,
      String country,
      String game,
      List<String> right,
      int total,
      long durationMs,
      Instant startedAt,
      Instant finishedAt) {
    try {
      AreaSummary saved =
          jdbc.sql(
                  """
                  INSERT INTO area_results (user_id, client_result_id, country, game, score, total,
                                            duration_ms, started_at, finished_at, right_ids)
                  VALUES (:userId, :id, :country, :game, :score, :total, :durationMs, :startedAt,
                          :finishedAt, :rightIds)
                  RETURNING
                  """
                      + COLUMNS)
              .param("userId", userId)
              .param("id", id)
              .param("country", country)
              .param("game", game)
              .param("score", right.size())
              .param("total", total)
              .param("durationMs", durationMs)
              .param("startedAt", OffsetDateTime.ofInstant(startedAt, ZoneOffset.UTC))
              .param("finishedAt", OffsetDateTime.ofInstant(finishedAt, ZoneOffset.UTC))
              .param("rightIds", right.toArray(String[]::new))
              .query((rs, row) -> summary(rs))
              .single();
      return new Saved(saved, true);
    } catch (DuplicateKeyException e) {
      // The same game sent twice at once: the unique constraint stops the second.
      return new Saved(saved(userId, id).orElseThrow(() -> e), false);
    } catch (DataIntegrityViolationException e) {
      if (!users.existsById(userId)) throw new AccountGoneException(userId);
      throw e;
    }
  }

  /** A page of the player's games, newest saved first, and the id of the next page's (or null). */
  record Page(List<AreaSummary> results, UUID next) {}

  Page results(long userId, UUID before) {
    OffsetDateTime cursorSavedAt = OffsetDateTime.MAX;
    long cursorId = Long.MAX_VALUE;
    if (before != null) {
      record Cursor(OffsetDateTime savedAt, long id) {}
      Cursor cursor =
          jdbc.sql(
                  """
                  SELECT saved_at, id FROM area_results
                  WHERE user_id = :userId AND client_result_id = :id
                  """)
              .param("userId", userId)
              .param("id", before)
              .query((rs, row) ->
                  new Cursor(rs.getObject("saved_at", OffsetDateTime.class), rs.getLong("id")))
              .optional()
              .orElseThrow(
                  () -> new InvalidFieldsException(Map.of("before", "is not one of your games")));
      cursorSavedAt = cursor.savedAt();
      cursorId = cursor.id();
    }
    List<AreaSummary> found =
        jdbc.sql(
                "SELECT "
                    + COLUMNS
                    + """
                    FROM area_results
                    WHERE user_id = :userId AND (saved_at, id) < (:savedAt, :id)
                    ORDER BY saved_at DESC, id DESC
                    LIMIT :limit
                    """)
            .param("userId", userId)
            .param("savedAt", cursorSavedAt)
            .param("id", cursorId)
            .param("limit", PAGE_SIZE + 1)
            .query((rs, row) -> summary(rs))
            .list();
    if (found.size() <= PAGE_SIZE) return new Page(found, null);
    List<AreaSummary> page = List.copyOf(found.subList(0, PAGE_SIZE));
    return new Page(page, page.getLast().id());
  }

  /** The player's best for each country and game they played: the fewest missed, then the time. */
  List<AreaBest> bests(long userId) {
    return jdbc.sql(
            "SELECT DISTINCT ON (country, game) "
                + COLUMNS
                + """
                , count(*) OVER kind AS played,
                  count(*) FILTER (WHERE score = total) OVER kind AS full_games
                FROM area_results
                WHERE user_id = :userId
                WINDOW kind AS (PARTITION BY country, game)
                ORDER BY country, game, total DESC, total - score, round(duration_ms / 100.0), saved_at, id
                """)
        .param("userId", userId)
        .query((rs, row) -> {
          AreaSummary best = summary(rs);
          return new AreaBest(
              best.country(), best.game(), rs.getInt("played"), rs.getInt("full_games"), best);
        })
        .list();
  }

  /**
   * Each player's best round of finding in a country, ranked: only rounds of as many places as the
   * country has today, and none faster than the countries' boards allow per question. {@code
   * :shownAnyway} is an account on it even if hidden (-1: none), so a hidden player can be told the
   * place they would have.
   */
  private static final String RANKED =
      """
      WITH best AS (
        SELECT DISTINCT ON (a.user_id)
               a.user_id, u.username, a.score, a.total, a.duration_ms, a.client_result_id,
               round(a.duration_ms / 100.0) AS tenths, a.saved_at, a.id
        FROM area_results a JOIN users u ON u.id = a.user_id
        WHERE a.country = :country AND a.game = 'find' AND a.total = :total
          AND a.duration_ms >= :minDuration
          AND (NOT u.hidden_from_leaderboards OR u.id = :shownAnyway)
        ORDER BY a.user_id, a.score DESC, tenths, a.saved_at, a.id
      ),
      ranked AS (
        SELECT best.*,
               rank() OVER (ORDER BY score DESC, tenths) AS rank,
               row_number() OVER (ORDER BY score DESC, tenths, saved_at, id) AS place,
               count(*) OVER () AS players
        FROM best
      )
      """;

  /** A query on a country's {@link #RANKED} rounds, with the parameters every such query has. */
  private StatementSpec ranked(String country, long shownAnyway, String query) {
    return jdbc.sql(RANKED + query)
        .param("country", country)
        .param("total", rules.totalIn(country))
        .param("minDuration", minDurationMs(country))
        .param("shownAnyway", shownAnyway);
  }

  /** Faster rounds are saved but not ranked. */
  private long minDurationMs(String country) {
    return LeaderboardService.MIN_TIME_PER_QUESTION.toMillis() * rules.totalIn(country);
  }

  private void requireCountry(String country) {
    if (rules.totalIn(country) == 0) {
      throw new InvalidFieldsException(Map.of("country", "is not in the game"));
    }
  }

  /**
   * A country's leaderboard, with the logged-in player's own entry.
   *
   * @param userId null when logged out
   */
  AreaBoard board(String country, Long userId) {
    requireCountry(country);
    long me = userId == null ? -1L : userId;
    record Placed(long place, long userId, int players, AreaEntry entry) {}
    List<Placed> placed =
        ranked(
                country,
                -1L,
                "SELECT * FROM ranked WHERE place <= :top OR user_id = :me ORDER BY place")
            .param("top", TOP)
            .param("me", me)
            .query((rs, row) ->
                new Placed(
                    rs.getLong("place"),
                    rs.getLong("user_id"),
                    rs.getInt("players"),
                    new AreaEntry(
                        rs.getInt("rank"),
                        rs.getString("username"),
                        rs.getInt("score"),
                        rs.getInt("total"),
                        rs.getLong("duration_ms"),
                        instant(rs, "saved_at"))))
            .list();
    List<AreaEntry> entries =
        placed.stream().filter(p -> p.place() <= TOP).map(Placed::entry).toList();
    AreaEntry you =
        placed.stream()
            .filter(p -> p.place() > TOP && p.userId() == me)
            .map(Placed::entry)
            .findFirst()
            .orElse(null);
    int players = placed.isEmpty() ? 0 : placed.getFirst().players();
    return new AreaBoard(entries, you, players);
  }

  /** Whether the leaderboard ranks the game: a round of the country's size today. */
  boolean isRanked(AreaSummary result) {
    return result.game().equals(FIND) && result.total() == rules.totalIn(result.country());
  }

  /**
   * The player's place on the country's leaderboard after saving a round; empty for a game that
   * isn't ranked. A hidden player gets the place they would have.
   */
  Optional<AreaPlace> placeOf(long userId, AreaSummary result) {
    if (!isRanked(result)) return Optional.empty();
    return ranked(
            result.country(),
            userId,
            "SELECT rank, players, client_result_id FROM ranked WHERE user_id = :me")
        .param("me", userId)
        .query((rs, row) ->
            new AreaPlace(
                rs.getInt("rank"),
                rs.getInt("players"),
                result.id().equals(rs.getObject("client_result_id", UUID.class))))
        .optional();
  }

  /**
   * The rank a round nobody saved would have (ADR 0040), for a logged-out player. The browser's
   * word: nothing is stored.
   *
   * @return null when the round is too fast to be ranked, and for a map, which is on no leaderboard
   */
  Integer rankFor(String country, String game, Integer score, Long durationMs) {
    requireCountry(country);
    if (game.equals(FILL)) return null;
    if (!game.equals(FIND)) throw new InvalidFieldsException(Map.of("game", "is not a game"));
    int total = rules.totalIn(country);
    if (score == null || score < 0 || score > total) {
      throw new InvalidFieldsException(Map.of("score", "must be from 0 to " + total));
    }
    if (durationMs == null || durationMs < 0) {
      throw new InvalidFieldsException(Map.of("durationMs", "must be 0 or more"));
    }
    if (durationMs < minDurationMs(country)) return null;
    return ranked(
            country,
            -1L,
            """
            SELECT count(*) + 1 FROM ranked
            WHERE score > :score OR (score = :score AND tenths < round(:durationMs / 100.0))
            """)
        .param("score", score)
        .param("durationMs", durationMs)
        .query(Integer.class)
        .single();
  }

  private static AreaSummary summary(ResultSet rs) throws SQLException {
    return new AreaSummary(
        rs.getObject("client_result_id", UUID.class),
        rs.getString("country"),
        rs.getString("game"),
        rs.getInt("score"),
        rs.getInt("total"),
        rs.getLong("duration_ms"),
        instant(rs, "started_at"),
        instant(rs, "finished_at"),
        instant(rs, "saved_at"));
  }

  private static Instant instant(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, OffsetDateTime.class).toInstant();
  }
}
