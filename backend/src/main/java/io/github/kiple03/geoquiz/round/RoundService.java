package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Saving a player's rounds and listing them (ADR 0012). The player is the account id from the
 * session ({@code AccountUser.id()}, ADR 0016), never a name.
 */
@Service
public class RoundService {

  /** How many rounds a page of {@link #rounds} holds. */
  static final int PAGE_SIZE = 20;

  private final RoundRepository rounds;
  private final UserRepository users;
  private final RoundRules rules;
  private final JdbcClient jdbc;
  private final Clock clock;

  RoundService(
      RoundRepository rounds,
      UserRepository users,
      RoundRules rules,
      JdbcClient jdbc,
      Clock clock) {
    this.rounds = rounds;
    this.users = users;
    this.rules = rules;
    this.jdbc = jdbc;
    this.clock = clock;
  }

  /** The saved round, and whether this call saved it (false: it was saved before). */
  record Saved(RoundSummary round, boolean created) {}

  /**
   * The player's round with this id, if they saved it before. Without its answers, in one query on
   * one connection.
   */
  Optional<RoundSummary> saved(long userId, UUID roundId) {
    return jdbc.sql(
            """
            SELECT client_round_id, mode_id, answer_method, regions, territories, score, total,
                   started_at, finished_at, duration_ms, saved_at
            FROM rounds
            WHERE user_id = :userId AND client_round_id = :roundId
            """)
        .param("userId", userId)
        .param("roundId", roundId)
        .query((rs, row) -> summary(rs))
        .optional();
  }

  /**
   * Checks and saves a round for the player. A round whose id the player has saved before is not
   * saved again: the stored one is returned, whatever the new request says.
   *
   * @throws InvalidRoundException if the round breaks {@link RoundRules}
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  Saved save(long userId, SaveRoundRequest request) {
    Optional<RoundSummary> existing = saved(userId, request.id());
    if (existing.isPresent()) {
      return new Saved(existing.get(), false);
    }

    Map<String, String> problems = rules.problems(request);
    if (!problems.isEmpty()) {
      throw new InvalidRoundException(problems);
    }

    try {
      return new Saved(RoundSummary.of(rounds.save(toRound(userId, request))), true);
    } catch (DuplicateKeyException e) {
      // The same round sent twice at once: the unique constraint stops the second.
      return new Saved(saved(userId, request.id()).orElseThrow(() -> e), false);
    } catch (DataIntegrityViolationException e) {
      // The account was deleted since the session was checked: its id is no user's any more.
      if (!users.existsById(userId)) throw new AccountGoneException(userId);
      throw e;
    }
  }

  /** A page of a player's rounds, and the id to ask for the next page with (null: none). */
  record Page(List<RoundSummary> rounds, UUID next) {}

  /**
   * A page of the player's rounds, newest saved first, without answers: the first page, or the
   * rounds saved before the round {@code before}. Paging by round rather than by row count, so a
   * round saved meanwhile doesn't push a round onto the next page twice.
   *
   * @param modeId only this game's rounds (ADR 0022); null for all
   * @throws InvalidRoundException if {@code modeId} is not a game mode, or {@code before} is not
   *     one of the player's rounds
   */
  Page rounds(long userId, String modeId, UUID before) {
    if (modeId != null && !GameModes.IDS.contains(modeId)) {
      throw new InvalidRoundException(Map.of("mode", "is not a known game mode"));
    }
    // Every round is before this one when there is no cursor.
    OffsetDateTime cursorSavedAt = OffsetDateTime.MAX;
    long cursorId = Long.MAX_VALUE;
    if (before != null) {
      Cursor cursor =
          jdbc.sql(
                  """
                  SELECT saved_at, id FROM rounds
                  WHERE user_id = :userId AND client_round_id = :roundId
                  """)
              .param("userId", userId)
              .param("roundId", before)
              .query((rs, row) ->
                  new Cursor(rs.getObject("saved_at", OffsetDateTime.class), rs.getLong("id")))
              .optional()
              .orElseThrow(
                  () -> new InvalidRoundException(Map.of("before", "is not one of your rounds")));
      cursorSavedAt = cursor.savedAt();
      cursorId = cursor.id();
    }
    List<RoundSummary> found =
        jdbc.sql(
                """
                SELECT client_round_id, mode_id, answer_method, regions, territories, score, total,
                       started_at, finished_at, duration_ms, saved_at
                FROM rounds
                WHERE user_id = :userId AND (saved_at, id) < (:savedAt, :id)
                  AND (CAST(:modeId AS text) IS NULL OR mode_id = :modeId)
                ORDER BY saved_at DESC, id DESC
                LIMIT :limit
                """)
            .param("userId", userId)
            .param("modeId", modeId)
            .param("savedAt", cursorSavedAt)
            .param("id", cursorId)
            // One more than a page: whether there is a next page.
            .param("limit", PAGE_SIZE + 1)
            .query((rs, row) -> summary(rs))
            .list();
    if (found.size() <= PAGE_SIZE) {
      return new Page(found, null);
    }
    List<RoundSummary> page = found.subList(0, PAGE_SIZE);
    return new Page(List.copyOf(page), page.getLast().id());
  }

  private record Cursor(OffsetDateTime savedAt, long id) {}

  /**
   * The best round for one set of settings: a mode, an answer method, regions (ADR 0022) and the
   * territories setting (ADR 0027).
   *
   * @param regions sorted; empty for the whole world
   * @param played how many rounds the player saved with these settings
   * @param perfect how many of them were all right
   */
  record SettingsBest(
      String modeId,
      String method,
      List<String> regions,
      boolean territories,
      int played,
      int perfect,
      RoundSummary best) {}

  /**
   * The player's best round for each set of settings they played, by mode, method, regions and
   * territories setting. Best, as the boards rank (ADR 0022): the highest score (share right, then
   * the most questions, for settings that give rounds of different lengths), then the shortest time
   * in tenths of a second (as shown), then the first saved (a tie keeps the round that reached it
   * first).
   */
  List<SettingsBest> bests(long userId) {
    return jdbc.sql(
            """
            SELECT DISTINCT ON (mode_id, answer_method, regions, territories)
                   client_round_id, mode_id, answer_method, regions, territories, score, total,
                   started_at, finished_at, duration_ms, saved_at,
                   count(*) OVER settings AS played,
                   count(*) FILTER (WHERE score = total) OVER settings AS perfect
            FROM rounds
            WHERE user_id = :userId
            WINDOW settings AS (PARTITION BY mode_id, answer_method, regions, territories)
            ORDER BY mode_id, answer_method, regions, territories,
                     score::numeric / total DESC, total DESC,
                     round(duration_ms / 100.0), saved_at, id
            """)
        .param("userId", userId)
        .query((rs, row) -> {
          RoundSummary best = summary(rs);
          return new SettingsBest(
              best.modeId(),
              best.method(),
              best.regions(),
              best.territories(),
              rs.getInt("played"),
              rs.getInt("perfect"),
              best);
        })
        .list();
  }

  /**
   * Times are cut to microseconds, what Postgres stores, so the 201 answer shows the same times as
   * every later read of the round.
   */
  private Round toRound(long userId, SaveRoundRequest request) {
    List<Round.Answer> answers =
        request.answers().stream()
            .map(a ->
                new Round.Answer(
                    a.targetId(),
                    a.answer(),
                    a.typed(),
                    RoundRules.isCorrect(a),
                    stored(a.askedAt()),
                    stored(a.answeredAt())))
            .toList();
    // How long the questions were asked (ADR 0026), from the times as stored.
    long durationMs =
        answers.stream()
            .mapToLong(a -> Duration.between(a.askedAt(), a.answeredAt()).toMillis())
            .sum();
    int score = (int) request.answers().stream().filter(RoundRules::isCorrect).count();
    return new Round(
        null,
        userId,
        request.id(),
        request.modeId(),
        request.method(),
        request.regions().stream().sorted().toList(),
        request.territories(),
        score,
        answers.size(),
        stored(request.startedAt()),
        stored(request.finishedAt()),
        durationMs,
        stored(clock.instant()),
        answers);
  }

  private static Instant stored(Instant time) {
    return time.truncatedTo(ChronoUnit.MICROS);
  }

  private static RoundSummary summary(ResultSet rs) throws SQLException {
    Array regions = rs.getArray("regions");
    try {
      return new RoundSummary(
          rs.getObject("client_round_id", UUID.class),
          rs.getString("mode_id"),
          rs.getString("answer_method"),
          Arrays.asList((String[]) regions.getArray()),
          rs.getBoolean("territories"),
          rs.getInt("score"),
          rs.getInt("total"),
          instant(rs, "started_at"),
          instant(rs, "finished_at"),
          rs.getLong("duration_ms"),
          instant(rs, "saved_at"));
    } finally {
      regions.free();
    }
  }

  private static Instant instant(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, OffsetDateTime.class).toInstant();
  }
}
