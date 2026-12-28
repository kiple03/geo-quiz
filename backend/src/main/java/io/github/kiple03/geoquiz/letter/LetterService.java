package io.github.kiple03.geoquiz.letter;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.account.UserRepository;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The letters a player has collected in A to Z (ADR 0077). It is the player's own, on no
 * leaderboard, so the server takes the browser's word for how many were found.
 */
@Service
class LetterService {

  /**
   * A letter the player has played.
   *
   * @param found the most countries found in one go
   * @param collected whether all of them once were
   */
  record LetterResult(String letter, int found, boolean collected) {}

  private final JdbcClient jdbc;
  private final LetterData letters;
  private final UserRepository users;

  LetterService(JdbcClient jdbc, LetterData letters, UserRepository users) {
    this.jdbc = jdbc;
    this.letters = letters;
    this.users = users;
  }

  /** The player's letters, from A; those never played are left out. */
  List<LetterResult> lettersOf(long userId) {
    return jdbc.sql(
            """
            SELECT letter, found, collected_at IS NOT NULL AS collected
            FROM letter_results WHERE user_id = :userId ORDER BY letter
            """)
        .param("userId", userId)
        .query((rs, row) ->
            new LetterResult(
                rs.getString("letter"), rs.getInt("found"), rs.getBoolean("collected")))
        .list();
  }

  /**
   * Adds letters to the player's, the better of each: sending the same again changes nothing, and
   * nothing is ever lost.
   *
   * @param found how many were found, by letter; all of its countries collect the letter
   * @throws InvalidFieldsException for an unknown letter, or more than it has
   * @throws AccountGoneException if the account was deleted meanwhile (ADR 0016)
   */
  @Transactional
  void add(long userId, Map<String, Integer> found) {
    Map<String, String> problems = new LinkedHashMap<>();
    found.forEach((letter, count) -> {
      Integer total = letters.totals().get(letter);
      if (total == null) {
        problems.put("found", "has a letter that no country begins with");
      } else if (count < 1 || count > total) {
        problems.put("found." + letter, "must be from 1 to " + total);
      }
    });
    if (!problems.isEmpty()) throw new InvalidFieldsException(problems);
    // In order, so that two calls at once never wait for each other's rows.
    new TreeMap<>(found).forEach((letter, count) -> addOne(userId, letter, count));
  }

  private void addOne(long userId, String letter, int count) {
    try {
      jdbc.sql(
              """
              INSERT INTO letter_results AS mine (user_id, letter, found, collected_at)
              VALUES (:userId, :letter, :found, CASE WHEN :collected THEN now() END)
              ON CONFLICT (user_id, letter) DO UPDATE
              SET found = greatest(mine.found, excluded.found),
                  collected_at = coalesce(mine.collected_at, excluded.collected_at),
                  updated_at = now()
              WHERE excluded.found > mine.found
                 OR (mine.collected_at IS NULL AND excluded.collected_at IS NOT NULL)
              """)
          .param("userId", userId)
          .param("letter", letter)
          .param("found", count)
          .param("collected", count == letters.totals().get(letter))
          .update();
    } catch (DataIntegrityViolationException e) {
      // The foreign key: the transaction can't be asked anything more, so it isn't.
      throw new AccountGoneException(userId);
    }
  }
}
