package io.github.kiple03.geoquiz.round;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.MappedCollection;
import org.springframework.data.relational.core.mapping.Table;

/**
 * A saved round, a row of {@code rounds} with its answers in {@code round_answers} (ADR 0012).
 *
 * @param id null until saved; the database generates it. Never shown to clients.
 * @param clientRoundId the id the client chose, shown to clients as the round's id
 * @param answerMethod how the player answered (ADR 0022), one of {@link GameModes}' methods
 * @param regions sorted; empty for the whole world
 * @param territories whether the round also asked about territories (ADR 0027)
 * @param startedAt client clock
 * @param finishedAt client clock
 * @param durationMs the round's time (ADR 0026): how long its questions were asked, the sum of each
 *     answer's {@code answeredAt - askedAt}, worked out when saving
 * @param savedAt server clock
 */
@Table("rounds")
record Round(
    @Id Long id,
    long userId,
    UUID clientRoundId,
    String modeId,
    String answerMethod,
    List<String> regions,
    boolean territories,
    int score,
    int total,
    Instant startedAt,
    Instant finishedAt,
    long durationMs,
    Instant savedAt,
    @MappedCollection(idColumn = "round_id", keyColumn = "position") List<Answer> answers) {

  /**
   * One question of the round, in order, a row of {@code round_answers}.
   *
   * @param answer a country id; null for typed text that named no country (ADR 0022)
   * @param typed the text as typed, in a type round only
   * @param askedAt when the question was shown, client clock (ADR 0026)
   */
  @Table("round_answers")
  record Answer(
      String targetId,
      String answer,
      String typed,
      boolean correct,
      Instant askedAt,
      Instant answeredAt) {}
}
