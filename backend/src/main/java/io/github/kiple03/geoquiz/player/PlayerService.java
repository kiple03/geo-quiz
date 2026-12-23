package io.github.kiple03.geoquiz.player;

import io.github.kiple03.geoquiz.fill.FillService;
import io.github.kiple03.geoquiz.leaderboard.LeaderboardService;
import io.github.kiple03.geoquiz.progress.ProgressService;
import io.github.kiple03.geoquiz.progress.ProgressService.Globe;
import io.github.kiple03.geoquiz.progress.ProgressService.Progress;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What anyone may see of a player (ADR 0060). {@link PlayerPage} is the whole of it: never a round
 * or an answer, when they last played, their email address or their account id.
 */
@Service
class PlayerService {

  /**
   * As at registration ({@code users_username_format}). Checked first: the database's {@code
   * lower()} turns some other letters into these.
   */
  private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9_-]{3,20}");

  private final JdbcClient jdbc;
  private final ProgressService progress;
  private final LeaderboardService leaderboards;
  private final FillService fill;

  PlayerService(
      JdbcClient jdbc,
      ProgressService progress,
      LeaderboardService leaderboards,
      FillService fill) {
    this.jdbc = jdbc;
    this.progress = progress;
    this.leaderboards = leaderboards;
    this.fill = fill;
  }

  /**
   * A player's page.
   *
   * @param username as they registered it
   * @param since the day they registered (UTC); not the time
   * @param rounds how many rounds they have played, as on their own page
   * @param places the leaderboards that show them, in no particular order
   * @param fillPlaces the same for Fill the map
   * @param ahead null when logged out, and on the viewer's own page
   */
  record PlayerPage(
      String username,
      LocalDate since,
      int rounds,
      int perfectRounds,
      Progress globe,
      List<LeaderboardService.Place> places,
      List<FillService.Place> fillPlaces,
      Ahead ahead) {}

  /** On each globe, how many countries the player has discovered that the viewer hasn't. */
  record Ahead(int countries, int capitals, int flags) {}

  private record Player(long id, String username, LocalDate since) {}

  private record Totals(int rounds, int perfect) {}

  /**
   * The page of the player with this name, ignoring case; empty if there is none or they are
   * hidden.
   *
   * @param viewerId the logged-in player's account id, or null
   */
  @Transactional(readOnly = true)
  Optional<PlayerPage> page(String username, Long viewerId) {
    if (!USERNAME.matcher(username).matches()) return Optional.empty();
    return jdbc.sql(
            """
            SELECT id, username, created_at FROM users
            WHERE lower(username) = lower(:username) AND NOT hidden_from_leaderboards
            """)
        .param("username", username)
        .query((rs, row) ->
            new Player(
                rs.getLong("id"),
                rs.getString("username"),
                rs.getObject("created_at", OffsetDateTime.class)
                    .withOffsetSameInstant(ZoneOffset.UTC)
                    .toLocalDate()))
        .optional()
        .map(player -> pageOf(player, viewerId));
  }

  private PlayerPage pageOf(Player player, Long viewerId) {
    Totals totals =
        jdbc.sql(
                """
                SELECT count(*) AS rounds, count(*) FILTER (WHERE score = total) AS perfect
                FROM rounds WHERE user_id = :userId
                """)
            .param("userId", player.id())
            .query((rs, row) -> new Totals(rs.getInt("rounds"), rs.getInt("perfect")))
            .single();
    Progress globe = progress.of(player.id());
    Ahead ahead =
        viewerId == null || viewerId == player.id() ? null : ahead(globe, progress.of(viewerId));
    return new PlayerPage(
        player.username(),
        player.since(),
        totals.rounds(),
        totals.perfect(),
        globe,
        leaderboards.placesOf(player.id()),
        fill.placesOf(player.id()),
        ahead);
  }

  private static Ahead ahead(Progress player, Progress viewer) {
    return new Ahead(
        ahead(player.countries(), viewer.countries()),
        ahead(player.capitals(), viewer.capitals()),
        ahead(player.flags(), viewer.flags()));
  }

  private static int ahead(Globe player, Globe viewer) {
    Set<String> found = Set.copyOf(viewer.discovered());
    return (int) player.discovered().stream().filter(id -> !found.contains(id)).count();
  }
}
