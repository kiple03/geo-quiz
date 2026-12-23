package io.github.kiple03.geoquiz.fill;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.fill.FillRequests.FillBest;
import io.github.kiple03.geoquiz.fill.FillRequests.FillBoard;
import io.github.kiple03.geoquiz.fill.FillRequests.FillEntry;
import io.github.kiple03.geoquiz.fill.FillRequests.FillPlace;
import io.github.kiple03.geoquiz.fill.FillRequests.FillSummary;
import io.github.kiple03.geoquiz.fill.FillRequests.FoundRequest;
import io.github.kiple03.geoquiz.fill.FillRequests.SaveFillRequest;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.simple.JdbcClient.StatementSpec;
import org.springframework.stereotype.Service;

/**
 * Fill the map's saved games, bests (ADR 0047) and boards (ADR 0054). The player is the account id
 * from the session (ADR 0016), never a name. Ranked by most countries found, then the time in
 * tenths of a second (as shown), then the first saved.
 */
@Service
public class FillService {

  /** How many games a page of {@link #results} holds. */
  static final int PAGE_SIZE = 20;

  /** How many entries a board shows. */
  static final int TOP = 20;

  /** How many entries a board has on the leaderboards' first page (ADR 0056). */
  static final int SUMMARY_TOP = 3;

  private final JdbcClient jdbc;
  private final FillRules rules;
  private final UserRepository users;

  FillService(JdbcClient jdbc, FillRules rules, UserRepository users) {
    this.jdbc = jdbc;
    this.rules = rules;
    this.users = users;
  }

  /** The saved game, and whether this call saved it (false: it was saved before). */
  record Saved(FillSummary result, boolean created) {}

  private static final String COLUMNS =
      """
      client_result_id, region, hard, found, total, duration_ms, started_at, finished_at, saved_at
      """;

  /** The player's game with this id, if they saved it before. */
  Optional<FillSummary> saved(long userId, UUID id) {
    return jdbc.sql(
            "SELECT "
                + COLUMNS
                + " FROM fill_results WHERE user_id = :userId AND client_result_id = :id")
        .param("userId", userId)
        .param("id", id)
        .query((rs, row) -> summary(rs))
        .optional();
  }

  /**
   * Checks and saves a game. One saved before under the same id is not saved again.
   *
   * @throws InvalidFieldsException if the game breaks {@link FillRules}
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  Saved save(long userId, SaveFillRequest game) {
    Optional<FillSummary> existing = saved(userId, game.id());
    if (existing.isPresent()) return new Saved(existing.get(), false);
    Map<String, String> problems = rules.problems(game);
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);

    String[] ids = game.found().stream().map(FoundRequest::id).toArray(String[]::new);
    try {
      FillSummary saved =
          jdbc.sql(
                  """
                  INSERT INTO fill_results (user_id, client_result_id, region, hard, found, total,
                                            duration_ms, started_at, finished_at, found_ids)
                  VALUES (:userId, :id, :region, :hard, :found, :total, :durationMs, :startedAt,
                          :finishedAt, :foundIds)
                  RETURNING
                  """
                      + COLUMNS)
              .param("userId", userId)
              .param("id", game.id())
              .param("region", game.region())
              .param("hard", game.hard())
              .param("found", ids.length)
              .param("total", rules.totalIn(game.region()))
              .param("durationMs", game.durationMs())
              .param("startedAt", OffsetDateTime.ofInstant(game.startedAt(), ZoneOffset.UTC))
              .param("finishedAt", OffsetDateTime.ofInstant(game.finishedAt(), ZoneOffset.UTC))
              .param("foundIds", ids)
              .query((rs, row) -> summary(rs))
              .single();
      return new Saved(saved, true);
    } catch (DuplicateKeyException e) {
      // The same game sent twice at once: the unique constraint stops the second.
      return new Saved(saved(userId, game.id()).orElseThrow(() -> e), false);
    } catch (DataIntegrityViolationException e) {
      if (!users.existsById(userId)) throw new AccountGoneException(userId);
      throw e;
    }
  }

  /** A page of the player's games, newest saved first, and the id of the next page's (or null). */
  record Page(List<FillSummary> results, UUID next) {}

  Page results(long userId, UUID before) {
    OffsetDateTime cursorSavedAt = OffsetDateTime.MAX;
    long cursorId = Long.MAX_VALUE;
    if (before != null) {
      record Cursor(OffsetDateTime savedAt, long id) {}
      Cursor cursor =
          jdbc.sql(
                  """
                  SELECT saved_at, id FROM fill_results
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
    List<FillSummary> found =
        jdbc.sql(
                "SELECT "
                    + COLUMNS
                    + """
                    FROM fill_results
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
    List<FillSummary> page = List.copyOf(found.subList(0, PAGE_SIZE));
    return new Page(page, page.getLast().id());
  }

  /**
   * The player's best game for each region and hard setting they played: the fewest countries
   * missed, then the time. Not the most found: a region can change size (ADR 0050).
   */
  List<FillBest> bests(long userId) {
    return jdbc.sql(
            "SELECT DISTINCT ON (region, hard) "
                + COLUMNS
                + """
                , count(*) OVER settings AS played,
                  count(*) FILTER (WHERE found = total) OVER settings AS full_maps
                FROM fill_results
                WHERE user_id = :userId
                WINDOW settings AS (PARTITION BY region, hard)
                ORDER BY region NULLS FIRST, hard, total - found, round(duration_ms / 100.0),
                         saved_at, id
                """)
        .param("userId", userId)
        .query((rs, row) -> {
          FillSummary best = summary(rs);
          return new FillBest(
              best.region(), best.hard(), rs.getInt("played"), rs.getInt("full_maps"), best);
        })
        .list();
  }

  /**
   * Each player's best game on the boards that {@code %s} picks (a condition on the games {@code
   * f}, which also compares their size), ranked on each board. Only games of the region's size
   * today count, sorted out before each player's best is picked, so an old one never hides a newer
   * one (ADR 0054). A game faster than the least gap per country found isn't ranked. {@code
   * :shownAnyway} is an account on the board even if hidden (-1: none), so a hidden player can be
   * told the place they would have.
   */
  private static final String RANKED =
      """
      WITH best AS (
        SELECT DISTINCT ON (f.region, f.hard, f.user_id)
               f.region, f.hard, f.user_id, u.username, f.found, f.total, f.duration_ms,
               round(f.duration_ms / 100.0) AS tenths, f.saved_at, f.id
        FROM fill_results f JOIN users u ON u.id = f.user_id
        WHERE %s AND f.found > 0
          AND f.duration_ms >= f.found * :minGap
          AND (NOT u.hidden_from_leaderboards OR u.id = :shownAnyway)
        ORDER BY f.region, f.hard, f.user_id, f.found DESC, tenths, f.saved_at, f.id
      ),
      ranked AS (
        SELECT best.*,
               rank() OVER (board ORDER BY found DESC, tenths) AS rank,
               row_number() OVER (board ORDER BY found DESC, tenths, saved_at, id) AS place,
               count(*) OVER (board) AS players
        FROM best
        WINDOW board AS (PARTITION BY region, hard)
      )
      """;

  /**
   * A query on one board's {@link #RANKED} games, with the parameters every such query has. The
   * whole world has a condition of its own: {@code IS NOT DISTINCT FROM} can't use the index.
   *
   * @param region null for the whole world
   */
  private StatementSpec ranked(String region, boolean hard, long shownAnyway, String query) {
    String where =
        (region == null ? "f.region IS NULL" : "f.region = :region")
            + " AND f.hard = :hard AND f.total = :total";
    return counted(where, shownAnyway, query)
        .param("region", region)
        .param("hard", hard)
        .param("total", rules.totalIn(region));
  }

  /** A query on the {@link #RANKED} games of the boards {@code where} picks. */
  private StatementSpec counted(String where, long shownAnyway, String query) {
    return jdbc.sql(RANKED.formatted(where) + query)
        .param("minGap", FillRules.MIN_GAP.toMillis())
        .param("shownAnyway", shownAnyway);
  }

  /**
   * Every board somebody is on, for the leaderboards' first page (ADR 0056), in one query.
   *
   * @param userId the logged-in player's account id, or null
   */
  public List<FillBoardSummary> summaries(Long userId) {
    long me = userId == null ? -1L : userId;
    List<String> regions = List.copyOf(rules.regions());
    record Row(
        String region,
        boolean hard,
        long place,
        long userId,
        int players,
        FillBoardSummary.Entry entry) {}
    record Key(String region, boolean hard) {}
    Map<Key, List<Row>> boards =
        counted(
                """
                (f.region IS NULL AND f.total = :worldTotal
                  OR (f.region, f.total) IN (
                    SELECT * FROM unnest(CAST(:regions AS text[]), CAST(:totals AS int[]))))
                """,
                -1L,
                """
                SELECT * FROM ranked
                WHERE place <= :top OR user_id = :me
                ORDER BY region NULLS FIRST, hard, place
                """)
            .param("worldTotal", rules.totalIn(null))
            .param("regions", regions.toArray(String[]::new))
            .param("totals", regions.stream().map(rules::totalIn).toArray(Integer[]::new))
            .param("top", SUMMARY_TOP)
            .param("me", me)
            .query((rs, row) ->
                new Row(
                    rs.getString("region"),
                    rs.getBoolean("hard"),
                    rs.getLong("place"),
                    rs.getLong("user_id"),
                    rs.getInt("players"),
                    new FillBoardSummary.Entry(
                        rs.getInt("rank"),
                        rs.getString("username"),
                        rs.getInt("found"),
                        rs.getInt("total"),
                        rs.getLong("duration_ms"),
                        instant(rs, "saved_at"))))
            .list()
            .stream()
            .collect(
                Collectors.groupingBy(
                    row -> new Key(row.region(), row.hard()),
                    LinkedHashMap::new,
                    Collectors.toList()));
    return boards.entrySet().stream()
        .map(board ->
            new FillBoardSummary(
                board.getKey().region(),
                board.getKey().hard(),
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

  private void requireRegion(String region) {
    if (rules.totalIn(region) == 0) {
      throw new InvalidFieldsException(Map.of("region", "is not a region"));
    }
  }

  /**
   * The board of a region (null: the whole world) and hard setting, with the logged-in player's own
   * entry.
   *
   * @param userId null when logged out
   */
  FillBoard board(String region, boolean hard, Long userId) {
    requireRegion(region);
    long me = userId == null ? -1L : userId;
    record Placed(long place, long userId, int players, FillEntry entry) {}
    List<Placed> placed =
        ranked(
                region,
                hard,
                -1L,
                "SELECT * FROM ranked WHERE place <= :top OR user_id = :me ORDER BY place")
            .param("top", TOP)
            .param("me", me)
            .query((rs, row) ->
                new Placed(
                    rs.getLong("place"),
                    rs.getLong("user_id"),
                    rs.getInt("players"),
                    new FillEntry(
                        rs.getInt("rank"),
                        rs.getString("username"),
                        rs.getInt("found"),
                        rs.getInt("total"),
                        rs.getLong("duration_ms"),
                        rs.getObject("saved_at", OffsetDateTime.class).toInstant())))
            .list();
    List<FillEntry> entries =
        placed.stream().filter(p -> p.place() <= TOP).map(Placed::entry).toList();
    FillEntry you =
        placed.stream()
            .filter(p -> p.place() > TOP && p.userId() == me)
            .map(Placed::entry)
            .findFirst()
            .orElse(null);
    int players = placed.isEmpty() ? 0 : placed.getFirst().players();
    return new FillBoard(entries, you, players);
  }

  /** Whether the boards rank the game: only one of its region's size today (ADR 0054). */
  boolean isOnABoard(FillSummary result) {
    return result.total() == rules.totalIn(result.region());
  }

  /**
   * The player's place on the game's board after saving it; empty for a game on no board. A hidden
   * player gets the place they would have.
   */
  Optional<FillPlace> placeOf(long userId, FillSummary result) {
    if (!isOnABoard(result)) return Optional.empty();
    return ranked(
            result.region(),
            result.hard(),
            userId,
            "SELECT rank, players FROM ranked WHERE user_id = :me")
        .param("me", userId)
        .query((rs, row) -> new FillPlace(rs.getInt("rank"), rs.getInt("players")))
        .optional();
  }

  /**
   * The rank a game nobody saved would have (ADR 0040), for a logged-out player. The browser's
   * word: nothing is stored.
   *
   * @return null when the game is too fast to be ranked
   */
  Integer rankFor(String region, boolean hard, Integer found, Long durationMs) {
    requireRegion(region);
    int total = rules.totalIn(region);
    if (found == null || found < 1 || found > total) {
      throw new InvalidFieldsException(Map.of("found", "must be from 1 to " + total));
    }
    if (durationMs == null || durationMs < 0) {
      throw new InvalidFieldsException(Map.of("durationMs", "must be 0 or more"));
    }
    if (durationMs < found * FillRules.MIN_GAP.toMillis()) return null;
    return ranked(
            region,
            hard,
            -1L,
            """
            SELECT count(*) + 1 FROM ranked
            WHERE found > :found OR (found = :found AND tenths < round(:durationMs / 100.0))
            """)
        .param("found", found)
        .param("durationMs", durationMs)
        .query(Integer.class)
        .single();
  }

  private static FillSummary summary(ResultSet rs) throws SQLException {
    return new FillSummary(
        rs.getObject("client_result_id", UUID.class),
        rs.getString("region"),
        rs.getBoolean("hard"),
        rs.getInt("found"),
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
