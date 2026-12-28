package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * The backend's mode list matches the frontend's modes (ADR 0012), with the same answer methods in
 * the same order (ADR 0022): a mode or method missing here could not save its rounds. Reads each
 * {@code frontend/src/game/modes/<mode>/mode.ts}; CI checks out the whole repository, like the
 * Maven build that copies countries.json.
 */
class GameModesTests {

  private static final Path MODES = Path.of("..", "frontend", "src", "game", "modes");
  private static final Pattern ID = Pattern.compile("^\s*id: '([^']+)',", Pattern.MULTILINE);
  private static final Pattern METHODS =
      Pattern.compile("^\\s*answerMethods: \\[([^\\]]*)\\],", Pattern.MULTILINE);
  private static final Pattern RANKED =
      Pattern.compile("^\\s*ranked: \\[([^\\]]*)\\],", Pattern.MULTILINE);

  @Test
  void listsEveryFrontendModeWithItsAnswerMethods() throws IOException {
    Map<String, List<String>> frontend = new HashMap<>();
    Map<String, List<String>> ranked = new HashMap<>();
    try (Stream<Path> dirs = Files.list(MODES)) {
      for (Path mode : dirs.map(dir -> dir.resolve("mode.ts")).filter(Files::exists).toList()) {
        String source = Files.readString(mode);
        Matcher id = ID.matcher(source);
        Matcher methods = METHODS.matcher(source);
        assertThat(id.find()).as("an id in %s", mode).isTrue();
        assertThat(methods.find()).as("answerMethods in %s", mode).isTrue();
        frontend.put(id.group(1), namesIn(methods.group(1)));
        Matcher some = RANKED.matcher(source);
        if (some.find()) ranked.put(id.group(1), namesIn(some.group(1)));
      }
    }

    assertThat(frontend).hasSizeGreaterThanOrEqualTo(5);
    assertThat(GameModes.METHODS).isEqualTo(frontend);
    assertThat(GameModes.RANKED).isEqualTo(ranked);
  }

  private static List<String> namesIn(String list) {
    return Arrays.stream(list.split(","))
        .map(name -> name.strip().replace("'", ""))
        .filter(name -> !name.isEmpty())
        .toList();
  }
}
