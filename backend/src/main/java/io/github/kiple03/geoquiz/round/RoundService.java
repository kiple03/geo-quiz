package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.account.User;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.round.RoundRequests.RoundSummary;
import io.github.kiple03.geoquiz.round.RoundRequests.SaveRoundRequest;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Saving a player's rounds and listing them (ADR 0012). */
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

  /** The player's round with this id, if they saved it before. */
  Optional<RoundSummary> saved(String username, UUID roundId) {
    return rounds.findByUserIdAndClientRoundId(userId(username), roundId).map(RoundSummary::of);
  }

  /**
   * Checks and saves a round for the player. A round whose id the player has saved before is not
   * saved again: the stored one is returned, whatever the new request says.
   *
   * @throws InvalidRoundException if the round breaks {@link RoundRules}
   */
  Saved save(String username, SaveRoundRequest request) {
    long userId = userId(username);
    Optional<Round> existing = rounds.findByUserIdAndClientRoundId(userId, request.id());
    if (existing.isPresent()) {
      return new Saved(RoundSummary.of(existing.get()), false);
    }

    Map<String, String> problems = rules.problems(request);
    if (!problems.isEmpty()) {
      throw new InvalidRoundException(problems);
    }

    try {
      return new Saved(RoundSummary.of(rounds.save(toRound(userId, request))), true);
    } catch (DuplicateKeyException e) {
      // The same round sent twice at once: the unique constraint stops the second.
      return new Saved(
          RoundSummary.of(
              rounds.findByUserIdAndClientRoundId(userId, request.id()).orElseThrow(() -> e)),
          false);
    }
  }

  /** A page of a player's rounds, and the id to ask for the next page with (null: none). */
  record Page(List<RoundSummary> rounds, UUID next) {}

  /**
   * A page of the player's rounds, newest saved first, without answers: the first page, or the
   * rounds saved before the round {@code before}. Paging by round rather than by row count, so a
   * round saved meanwhile doesn't push a round onto the next page twice.
   *
   * @throws InvalidRoundException if {@code before} is not one of the player's rounds
   */
  Page rounds(String username, UUID before) {
    long userId = userId(username);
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
                SELECT client_round_id, mode_id, regions, score, total,
                       started_at, finished_at, saved_at
                FROM rounds
                WHERE user_id = :userId AND (saved_at, id) < (:savedAt, :id)
                ORDER BY saved_at DESC, id DESC
                LIMIT :limit
                """)
            .param("userId", userId)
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

  /** A mode's best round, and how many rounds the player saved for it. */
  record ModeBest(String modeId, int played, RoundSummary best) {}

  /**
   * The player's best round for each mode they played, by mode id. Best: the highest share right,
   * then the most questions, then the shortest time, then the first saved (a tie keeps the round
   * that reached it first).
   */
  List<ModeBest> bests(String username) {
    return jdbc.sql(
            """
            SELECT DISTINCT ON (mode_id)
                   client_round_id, mode_id, regions, score, total,
                   started_at, finished_at, saved_at,
                   count(*) OVER (PARTITION BY mode_id) AS played
            FROM rounds
            WHERE user_id = :userId
            ORDER BY mode_id, score::numeric / total DESC, total DESC,
                     finished_at - started_at, saved_at, id
            """)
        .param("userId", userId(username))
        .query((rs, row) -> new ModeBest(rs.getString("mode_id"), rs.getInt("played"), summary(rs)))
        .list();
  }

  private long userId(String username) {
    return users
        .findByUsernameIgnoreCase(username)
        .map(User::id)
        .orElseThrow(() -> new IllegalStateException("Logged in as an unknown user: " + username));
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
                    a.targetId(), a.answer(), RoundRules.isCorrect(a), stored(a.answeredAt())))
            .toList();
    int score = (int) request.answers().stream().filter(RoundRules::isCorrect).count();
    return new Round(
        null,
        userId,
        request.id(),
        request.modeId(),
        request.regions().stream().sorted().toList(),
        score,
        answers.size(),
        stored(request.startedAt()),
        stored(request.finishedAt()),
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
          Arrays.asList((String[]) regions.getArray()),
          rs.getInt("score"),
          rs.getInt("total"),
          instant(rs, "started_at"),
          instant(rs, "finished_at"),
          instant(rs, "saved_at"));
    } finally {
      regions.free();
    }
  }

  private static Instant instant(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, OffsetDateTime.class).toInstant();
  }
}
