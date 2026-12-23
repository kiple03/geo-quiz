package io.github.kiple03.geoquiz.leaderboard;

import io.github.kiple03.geoquiz.fill.FillBoardSummary;
import io.github.kiple03.geoquiz.fill.FillService;
import io.github.kiple03.geoquiz.round.BoardPlace;
import io.github.kiple03.geoquiz.round.BoardPlaces;
import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.round.GameModes;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Leaderboards (ADR 0014, 0022, 0046): a board per mode, answer method and region choice (the whole
 * world or one region), with each player's best round on it. Rounds with territories are on no
 * board (ADR 0046).
 */
@Service
class LeaderboardService implements BoardPlaces {

  /** Only rounds of this many questions are ranked; keep in step with DEFAULT_QUESTION_COUNT. */
  static final int QUESTIONS = 10;

  /** Rounds faster than this per question are saved but not ranked. */
  static final Duration MIN_TIME_PER_QUESTION = Duration.ofMillis(500);

  /** How many entries a board shows. */
  static final int TOP = 20;

  /** How many entries a board has on the first page (ADR 0056). */
  static final int SUMMARY_TOP = 3;

  /**
   * Each player's best round on the boards that {@code boards} picks (a condition on the rounds
   * {@code r}), ranked on each board. Only rounds without territories are on a board (ADR 0046).
   * {@code :shownAnyway} is an account that is on the boards even if hidden (-1: none), so a hidden
   * player can be told the place they would have.
   */
  private static String ranked(String boards) {
    return """
    WITH best AS (
      SELECT DISTINCT ON (r.mode_id, r.answer_method, r.regions, r.user_id)
             r.mode_id, r.answer_method, r.regions,
             r.user_id, u.username, r.client_round_id, r.score, r.total,
             r.duration_ms,
             -- The time as the board shows it: ties are by what players see.
             round(r.duration_ms / 100.0) AS tenths,
             r.saved_at, r.id
      FROM rounds r JOIN users u ON u.id = r.user_id
      WHERE %s
        AND NOT r.territories
        AND r.total = :questions
        AND r.duration_ms >= :minDuration
        AND (NOT u.hidden_from_leaderboards OR u.id = :shownAnyway)
      ORDER BY r.mode_id, r.answer_method, r.regions, r.user_id,
               r.score DESC, tenths, r.saved_at, r.id
    ),
    ranked AS (
      SELECT best.*,
             rank() OVER (board ORDER BY score DESC, tenths) AS rank,
             row_number() OVER (board ORDER BY score DESC, tenths, saved_at, id) AS place,
             count(*) OVER (board) AS players
      FROM best
      WINDOW board AS (PARTITION BY mode_id, answer_method, regions)
    )
    """
        .formatted(boards);
  }

  /** One board: a mode, answer method and region choice. */
  private static final String RANKED =
      ranked(
          """
          r.mode_id = :modeId AND r.answer_method = :method
            AND r.regions = CAST(:regions AS text[])\
          """);

  private final CountryData countries;
  private final FillService fill;
  private final JdbcClient jdbc;

  LeaderboardService(CountryData countries, FillService fill, JdbcClient jdbc) {
    this.countries = countries;
    this.fill = fill;
    this.jdbc = jdbc;
  }

  /**
   * A player's place on a board.
   *
   * @param rank shared by players with the same score and time in tenths of a second (as shown)
   * @param durationMs the round's time (ADR 0026): how long its questions were asked
   */
  record Entry(int rank, String username, int score, int total, long durationMs, Instant savedAt) {}

  /**
   * A board.
   *
   * @param region null for the whole world
   * @param entries the top {@link #TOP}, best first
   * @param you the logged-in player's entry when they are on the board but not in {@code entries}
   */
  record Board(String modeId, String method, String region, List<Entry> entries, Entry you) {}

  /**
   * The board for a mode, answer method and region (null: the whole world).
   *
   * @param userId the logged-in player's account id, or null
   * @throws InvalidFieldsException for an unknown mode, a method the mode doesn't offer (or none),
   *     or a region without a board
   */
  Board board(String modeId, String method, String region, Long userId) {
    Map<String, String> problems = boardProblems(modeId, method, region);
    if (!problems.isEmpty()) {
      throw new InvalidFieldsException(problems);
    }

    // Ids are positive, so -1 matches nobody: a logged-out visitor has no "you" entry.
    long me = userId == null ? -1L : userId;

    List<Placed> placed =
        ranked(
                RANKED
                    + """
                    SELECT * FROM ranked
                    WHERE place <= :top OR user_id = :me
                    ORDER BY place
                    """,
                modeId,
                method,
                regionsOf(region),
                -1L)
            .param("top", TOP)
            .param("me", me)
            .query((rs, row) -> new Placed(rs.getLong("place"), rs.getLong("user_id"), entryOf(rs)))
            .list();

    List<Entry> entries = placed.stream().filter(p -> p.place() <= TOP).map(Placed::entry).toList();
    Entry you =
        placed.stream()
            .filter(p -> p.place() > TOP && p.userId() == me)
            .map(Placed::entry)
            .findFirst()
            .orElse(null);
    return new Board(modeId, method, region, entries, you);
  }

  /** What is wrong with the choice of a board, by field; empty if there is such a board. */
  private Map<String, String> boardProblems(String modeId, String method, String region) {
    Map<String, String> problems = new LinkedHashMap<>();
    if (!GameModes.IDS.contains(modeId)) {
      problems.put("modeId", "is not a known game mode");
    } else if (method == null) {
      problems.put("method", "is required");
    } else if (!GameModes.offers(modeId, method)) {
      problems.put("method", "is not an answer method of this game mode");
    }
    // A region with fewer places to ask (Antarctic) can't have a round that counts.
    if (region != null && countries.countIn(region, false) < QUESTIONS) {
      problems.put("region", "is not a region with a leaderboard");
    }
    return problems;
  }

  /**
   * The rank a round nobody saved would have on a board (ADR 0040), to tell a logged-out player
   * what saving it is worth. The score and time are the browser's word; nothing is stored, so a
   * made-up one only fools whoever sent it.
   *
   * @return null when the round is too fast to be ranked
   * @throws InvalidFieldsException as {@link #board}, or for a score or time that can't be
   */
  Integer rankFor(String modeId, String method, String region, Integer score, Long durationMs) {
    Map<String, String> problems = boardProblems(modeId, method, region);
    if (score == null || score < 0 || score > QUESTIONS) {
      problems.put("score", "must be from 0 to " + QUESTIONS);
    }
    if (durationMs == null || durationMs < 0) {
      problems.put("durationMs", "must be 0 or more");
    }
    if (!problems.isEmpty()) {
      throw new InvalidFieldsException(problems);
    }
    if (durationMs < MIN_TIME_PER_QUESTION.toMillis() * QUESTIONS) return null;
    // Shared with players of the same score and time as shown, like every rank.
    return ranked(
            RANKED
                + """
                SELECT count(*) + 1 FROM ranked
                WHERE score > :score
                   OR (score = :score AND tenths < round(:durationMs / 100.0))
                """,
            modeId,
            method,
            regionsOf(region),
            -1L)
        .param("score", score)
        .param("durationMs", durationMs)
        .query(Integer.class)
        .single();
  }

  private record Placed(long place, long userId, Entry entry) {}

  @Override
  public boolean couldBeOnABoard(SavedRound round) {
    return round.regions().size() <= 1
        && !round.territories()
        && round.total() == QUESTIONS
        && round.time().compareTo(MIN_TIME_PER_QUESTION.multipliedBy(QUESTIONS)) >= 0
        && GameModes.offers(round.modeId(), round.method());
  }

  @Override
  public Optional<BoardPlace> placeOf(SavedRound round) {
    if (!couldBeOnABoard(round)) return Optional.empty();
    String region = round.regions().isEmpty() ? null : round.regions().getFirst();
    return ranked(
            RANKED + "SELECT rank, players, client_round_id FROM ranked WHERE user_id = :me",
            round.modeId(),
            round.method(),
            regionsOf(region),
            round.userId())
        .param("me", round.userId())
        .query((rs, row) ->
            new BoardPlace(
                region,
                rs.getInt("rank"),
                rs.getInt("players"),
                round.roundId().equals(rs.getObject("client_round_id", UUID.class))))
        .optional();
  }

  private static String[] regionsOf(String region) {
    return region == null ? new String[0] : new String[] {region};
  }

  private JdbcClient.StatementSpec ranked(
      String sql, String modeId, String method, String[] regions, long shownAnyway) {
    return counted(jdbc.sql(sql), shownAnyway)
        .param("modeId", modeId)
        .param("method", method)
        .param("regions", regions);
  }

  /** The parameters of {@link #ranked(String)} that every query shares. */
  private static JdbcClient.StatementSpec counted(JdbcClient.StatementSpec sql, long shownAnyway) {
    return sql.param("questions", QUESTIONS)
        .param("minDuration", MIN_TIME_PER_QUESTION.toMillis() * QUESTIONS)
        .param("shownAnyway", shownAnyway);
  }

  /**
   * A board on the first page (ADR 0056).
   *
   * @param region null for the whole world
   * @param players how many players are on it
   * @param top the first {@link #SUMMARY_TOP}, best first
   * @param yourRank null when logged out or not on it (a hidden player is not on it)
   */
  record BoardSummary(
      String modeId,
      String method,
      String region,
      int players,
      List<Entry> top,
      Integer yourRank) {}

  /**
   * The first page (ADR 0056).
   *
   * @param boards the rounds' boards
   * @param fillBoards Fill the map's
   * @param lastRegion the region the player last played, which the page opens on; null for the
   *     whole world, when logged out, or before their first game
   */
  record Boards(List<BoardSummary> boards, List<FillBoardSummary> fillBoards, String lastRegion) {}

  /**
   * Every board somebody is on, of the whole world and each region; the frontend knows which boards
   * exist and their order.
   *
   * @param userId the logged-in player's account id, or null
   */
  Boards boards(Long userId) {
    return new Boards(
        roundBoards(userId), fill.summaries(userId), userId == null ? null : lastRegion(userId));
  }

  private List<BoardSummary> roundBoards(Long userId) {
    long me = userId == null ? -1L : userId;
    record Key(String modeId, String method, String region) {}
    record Row(Key board, long place, long userId, int players, Entry entry) {}
    Map<Key, List<Row>> boards =
        counted(
                jdbc.sql(
                    ranked("cardinality(r.regions) <= 1")
                        + """
                        SELECT ranked.*, regions[1] AS region FROM ranked
                        WHERE place <= :top OR user_id = :me
                        ORDER BY mode_id, answer_method, regions, place
                        """),
                -1L)
            .param("top", SUMMARY_TOP)
            .param("me", me)
            .query((rs, row) ->
                new Row(
                    new Key(
                        rs.getString("mode_id"),
                        rs.getString("answer_method"),
                        rs.getString("region")),
                    rs.getLong("place"),
                    rs.getLong("user_id"),
                    rs.getInt("players"),
                    entryOf(rs)))
            .list()
            .stream()
            .collect(Collectors.groupingBy(Row::board, LinkedHashMap::new, Collectors.toList()));
    return boards.entrySet().stream()
        .map(board ->
            new BoardSummary(
                board.getKey().modeId(),
                board.getKey().method(),
                board.getKey().region(),
                board.getValue().getFirst().players(),
                board.getValue().stream()
                    .filter(row -> row.place() <= SUMMARY_TOP)
                    .map(Row::entry)
                    .toList(),
                board.getValue().stream()
                    .filter(row -> row.userId() == me)
                    .map(row -> row.entry().rank())
                    .findFirst()
                    .orElse(null)))
        .toList();
  }

  /**
   * The region of the player's newest saved round or map, null for the whole world or if there is
   * none. Rounds on several regions are passed over: no choice on the page stands for them.
   */
  private String lastRegion(long userId) {
    // Wrapped, as an Optional can't hold the whole world's null.
    record Last(String region) {}
    return jdbc.sql(
            """
            SELECT region FROM (
              (SELECT regions[1] AS region, saved_at FROM rounds
               WHERE user_id = :userId AND cardinality(regions) <= 1
               ORDER BY saved_at DESC, id DESC LIMIT 1)
              UNION ALL
              (SELECT region, saved_at FROM fill_results
               WHERE user_id = :userId
               ORDER BY saved_at DESC, id DESC LIMIT 1)
            ) AS newest
            ORDER BY saved_at DESC LIMIT 1
            """)
        .param("userId", userId)
        .query((rs, row) -> new Last(rs.getString("region")))
        .optional()
        .map(Last::region)
        .orElse(null);
  }

  private static Entry entryOf(ResultSet rs) throws SQLException {
    return new Entry(
        rs.getInt("rank"),
        rs.getString("username"),
        rs.getInt("score"),
        rs.getInt("total"),
        rs.getLong("duration_ms"),
        rs.getObject("saved_at", OffsetDateTime.class).toInstant());
  }
}
