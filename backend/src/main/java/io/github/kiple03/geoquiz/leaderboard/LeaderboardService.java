package io.github.kiple03.geoquiz.leaderboard;

import io.github.kiple03.geoquiz.account.User;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.round.GameModes;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Leaderboards (ADR 0014): a board per mode and region choice (the whole world or one region), with
 * each player's best round on it.
 */
@Service
class LeaderboardService {

  /** Only rounds of this many questions are ranked; keep in step with DEFAULT_QUESTION_COUNT. */
  static final int QUESTIONS = 10;

  /** Rounds faster than this per question are saved but not ranked. */
  static final Duration MIN_TIME_PER_QUESTION = Duration.ofMillis(500);

  /** How many entries a board shows. */
  static final int TOP = 20;

  private final CountryData countries;
  private final UserRepository users;
  private final JdbcClient jdbc;

  LeaderboardService(CountryData countries, UserRepository users, JdbcClient jdbc) {
    this.countries = countries;
    this.users = users;
    this.jdbc = jdbc;
  }

  /**
   * A player's place on a board.
   *
   * @param rank shared by players with the same score and time in tenths of a second (as shown)
   * @param durationMs {@code finishedAt - startedAt}, client clock
   */
  record Entry(int rank, String username, int score, int total, long durationMs, Instant savedAt) {}

  /**
   * A board.
   *
   * @param region null for the whole world
   * @param entries the top {@link #TOP}, best first
   * @param you the logged-in player's entry when they are on the board but not in {@code entries}
   */
  record Board(String modeId, String region, List<Entry> entries, Entry you) {}

  /**
   * The board for a mode and region (null: the whole world).
   *
   * @param username the logged-in player, or null
   * @throws InvalidFieldsException for an unknown mode, or a region without a board
   */
  Board board(String modeId, String region, String username) {
    Map<String, String> problems = new LinkedHashMap<>();
    if (!GameModes.IDS.contains(modeId)) {
      problems.put("modeId", "is not a known game mode");
    }
    // A region with fewer countries (Antarctic) can't have a round that counts.
    if (region != null && countries.countIn(region) < QUESTIONS) {
      problems.put("region", "is not a region with a leaderboard");
    }
    if (!problems.isEmpty()) {
      throw new InvalidFieldsException(problems);
    }

    // Ids are positive, so -1 matches nobody: a logged-out visitor has no "you" entry.
    long me =
        Optional.ofNullable(username)
            .flatMap(users::findByUsernameIgnoreCase)
            .map(User::id)
            .orElse(-1L);
    String[] regions = region == null ? new String[0] : new String[] {region};

    List<Placed> placed =
        jdbc.sql(
                """
                WITH best AS (
                  SELECT DISTINCT ON (r.user_id)
                         r.user_id, u.username, r.score, r.total, r.started_at, r.finished_at,
                         -- The time as the board shows it: ties are by what players see.
                         round(extract(epoch FROM r.finished_at - r.started_at) * 10) AS tenths,
                         r.saved_at, r.id
                  FROM rounds r JOIN users u ON u.id = r.user_id
                  WHERE r.mode_id = :modeId AND r.regions = CAST(:regions AS text[])
                    AND r.total = :questions
                    AND r.finished_at - r.started_at >= :minDuration * interval '1 millisecond'
                    AND NOT u.hidden_from_leaderboards
                  ORDER BY r.user_id, r.score DESC, tenths, r.saved_at, r.id
                ),
                ranked AS (
                  SELECT best.*,
                         rank() OVER (ORDER BY score DESC, tenths) AS rank,
                         row_number() OVER (ORDER BY score DESC, tenths, saved_at, id) AS place
                  FROM best
                )
                SELECT * FROM ranked
                WHERE place <= :top OR user_id = :me
                ORDER BY place
                """)
            .param("modeId", modeId)
            .param("regions", regions)
            .param("questions", QUESTIONS)
            .param("minDuration", MIN_TIME_PER_QUESTION.toMillis() * QUESTIONS)
            .param("top", TOP)
            .param("me", me)
            .query((rs, row) ->
                new Placed(
                    rs.getLong("place"),
                    rs.getLong("user_id"),
                    new Entry(
                        rs.getInt("rank"),
                        rs.getString("username"),
                        rs.getInt("score"),
                        rs.getInt("total"),
                        Duration.between(
                                rs.getObject("started_at", OffsetDateTime.class),
                                rs.getObject("finished_at", OffsetDateTime.class))
                            .toMillis(),
                        rs.getObject("saved_at", OffsetDateTime.class).toInstant())))
            .list();

    List<Entry> entries = placed.stream().filter(p -> p.place() <= TOP).map(Placed::entry).toList();
    Entry you =
        placed.stream()
            .filter(p -> p.place() > TOP && p.userId() == me)
            .map(Placed::entry)
            .findFirst()
            .orElse(null);
    return new Board(modeId, region, entries, you);
  }

  private record Placed(long place, long userId, Entry entry) {}
}
