package io.github.kiple03.geoquiz.progress;

import io.github.kiple03.geoquiz.round.CountryData;
import io.github.kiple03.geoquiz.round.RoundProgress;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * A player's globe (ADR 0057): which countries they have discovered or spotted in each game. Worked
 * out from the saved rounds, the voyage's too, when read, not stored, so rounds from before it
 * count. Rounds count in the order they were saved. Territories are on no globe (ADR 0027), but the
 * countries of a round with territories are.
 */
@Service
public class ProgressService implements RoundProgress {

  /** One game's globe: country ids, sorted. The rest are not yet. */
  public record Globe(List<String> discovered, List<String> spotted) {}

  /** A player's globes. */
  public record Progress(Globe countries, Globe capitals, Globe flags) {}

  /** A country's answers, first saved first, as {@link Steps#of} reads them. */
  private static final String HISTORY =
      """
      string_agg(CASE WHEN a.correct THEN 'R' ELSE 'W' END, '' ORDER BY a.saved_at, a.voyage, a.id)\
      """;

  /**
   * Every answer of the player's rounds and of the voyage's (ADR 0068), whose questions each have
   * their own game. {@code voyage} keeps the ids of the two tables apart.
   */
  private static final String ANSWERS =
      """
      (SELECT r.user_id, r.mode_id, ra.target_id, ra.correct, r.saved_at, false AS voyage, r.id
       FROM rounds r JOIN round_answers ra ON ra.round_id = r.id
       UNION ALL
       SELECT v.user_id, va.mode_id, va.target_id, va.correct, v.saved_at, true, v.id
       FROM voyage_rounds v JOIN voyage_answers va ON va.voyage_round_id = v.id) AS a\
      """;

  private final JdbcClient jdbc;
  private final CountryData countries;

  ProgressService(JdbcClient jdbc, CountryData countries) {
    this.jdbc = jdbc;
    this.countries = countries;
  }

  /** The player's globes, by account id (ADR 0016). */
  public Progress of(long userId) {
    Map<GlobeGame, Globe> globes = new EnumMap<>(GlobeGame.class);
    for (GlobeGame game : GlobeGame.values()) {
      globes.put(game, new Globe(new ArrayList<>(), new ArrayList<>()));
    }
    jdbc.sql(
            """
            SELECT globe.game, a.target_id, %s AS history
            FROM %s
            JOIN %s ON globe.mode_id = a.mode_id
            WHERE a.user_id = :userId
            GROUP BY globe.game, a.target_id
            ORDER BY a.target_id
            """
                .formatted(HISTORY, ANSWERS, GlobeGame.SQL_TABLE))
        .param("userId", userId)
        .query(rs -> {
          String id = rs.getString("target_id");
          if (!isOnTheGlobe(id)) return;
          Globe globe = globes.get(GlobeGame.valueOf(rs.getString("game")));
          switch (Steps.of(rs.getString("history"))) {
            case DISCOVERED -> globe.discovered().add(id);
            case SPOTTED -> globe.spotted().add(id);
            case NOT_YET -> {}
          }
        });
    return new Progress(
        globes.get(GlobeGame.COUNTRIES),
        globes.get(GlobeGame.CAPITALS),
        globes.get(GlobeGame.FLAGS));
  }

  @Override
  public Changes changesBy(long userId, UUID roundId) {
    Changes changes = new Changes(new ArrayList<>(), new ArrayList<>());
    record SavedRound(long id, String modeId) {}
    SavedRound round =
        jdbc.sql(
                """
                SELECT id, mode_id FROM rounds
                WHERE user_id = :userId AND client_round_id = :roundId
                """)
            .param("userId", userId)
            .param("roundId", roundId)
            .query((rs, row) -> new SavedRound(rs.getLong("id"), rs.getString("mode_id")))
            .optional()
            .orElse(null);
    if (round == null) return changes;
    GlobeGame game = GlobeGame.of(round.modeId()).orElse(null);
    if (game == null) return null;
    // Only the countries this round asked, and only the rounds up to it: its own answer is last.
    // The player is a parameter, not this.user_id: with that PostgreSQL reads everybody's answers.
    jdbc.sql(
            """
            SELECT a.target_id, %s AS history
            FROM round_answers asked
            JOIN rounds this ON this.id = asked.round_id
            JOIN %s ON a.user_id = :userId AND a.mode_id IN (:modes)
                   AND a.target_id = asked.target_id
                   AND (a.saved_at, a.voyage, a.id) <= (this.saved_at, false, this.id)
            WHERE asked.round_id = :id
            GROUP BY a.target_id, asked.position
            ORDER BY asked.position
            """
                .formatted(HISTORY, ANSWERS))
        .param("id", round.id())
        .param("userId", userId)
        .param("modes", game.modes)
        .query(rs -> {
          String id = rs.getString("target_id");
          if (!isOnTheGlobe(id)) return;
          String history = rs.getString("history");
          Steps before = Steps.of(history.substring(0, history.length() - 1));
          Steps now = Steps.of(history);
          if (now == before) return;
          if (now == Steps.DISCOVERED) changes.discovered().add(id);
          else changes.spotted().add(id);
        });
    return changes;
  }

  private boolean isOnTheGlobe(String id) {
    return countries.exists(id) && !countries.isTerritory(id);
  }
}
