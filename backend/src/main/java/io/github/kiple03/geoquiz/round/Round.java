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
 * @param regions sorted; empty for the whole world
 * @param startedAt client clock
 * @param finishedAt client clock
 * @param savedAt server clock
 */
@Table("rounds")
record Round(
    @Id Long id,
    long userId,
    UUID clientRoundId,
    String modeId,
    List<String> regions,
    int score,
    int total,
    Instant startedAt,
    Instant finishedAt,
    Instant savedAt,
    @MappedCollection(idColumn = "round_id", keyColumn = "position") List<Answer> answers) {

  /** One question of the round, in order, a row of {@code round_answers}. */
  @Table("round_answers")
  record Answer(String targetId, String answer, boolean correct, Instant answeredAt) {}
}
