package io.github.kiple03.geoquiz.leaderboard;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * Only rounds of the frontend's question count are ranked (ADR 0014): if the two drift apart, no
 * new round reaches a board. Reads {@code frontend/src/game/engine/types.ts}, like GameModesTests.
 */
class QuestionCountTests {

  private static final Path TYPES = Path.of("..", "frontend", "src", "game", "engine", "types.ts");
  private static final Pattern COUNT =
      Pattern.compile("export const DEFAULT_QUESTION_COUNT = (\\d+);");

  @Test
  void matchesTheFrontendsDefaultQuestionCount() throws IOException {
    Matcher count = COUNT.matcher(Files.readString(TYPES));

    assertThat(count.find()).as("DEFAULT_QUESTION_COUNT in %s", TYPES).isTrue();
    assertThat(LeaderboardService.QUESTIONS).isEqualTo(Integer.parseInt(count.group(1)));
  }
}
