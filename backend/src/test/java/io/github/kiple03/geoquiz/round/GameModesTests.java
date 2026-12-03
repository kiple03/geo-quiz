package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * The backend's mode list matches the frontend's modes (ADR 0012): a mode missing here could not
 * save its rounds. Reads each {@code frontend/src/game/modes/<mode>/mode.ts}; CI checks out the
 * whole repository, like the Maven build that copies countries.json.
 */
class GameModesTests {

  private static final Path MODES = Path.of("..", "frontend", "src", "game", "modes");
  private static final Pattern ID = Pattern.compile("^\s*id: '([^']+)',", Pattern.MULTILINE);

  @Test
  void listsEveryFrontendMode() throws IOException {
    Set<String> frontendIds = new HashSet<>();
    try (Stream<Path> dirs = Files.list(MODES)) {
      for (Path mode : dirs.map(dir -> dir.resolve("mode.ts")).filter(Files::exists).toList()) {
        Matcher id = ID.matcher(Files.readString(mode));
        assertThat(id.find()).as("an id in %s", mode).isTrue();
        frontendIds.add(id.group(1));
      }
    }

    assertThat(frontendIds).hasSizeGreaterThanOrEqualTo(5);
    assertThat(GameModes.IDS).containsExactlyInAnyOrderElementsOf(frontendIds);
  }
}
