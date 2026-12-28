package io.github.kiple03.geoquiz.progress;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.round.GameModes;
import java.util.Arrays;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

class GlobeGameTests {

  @Test
  void everyModeIsOnOneGlobeOrOnNone() {
    assertThat(
            Stream.concat(
                Arrays.stream(GlobeGame.values()).flatMap(game -> game.modes.stream()),
                GlobeGame.OFF_GLOBE.stream()))
        .containsExactlyInAnyOrderElementsOf(GameModes.IDS);
  }

  @Test
  void aRightAnswerIsAStepOnAndAMissChangesNothing() {
    assertThat(Steps.of("")).isEqualTo(Steps.NOT_YET);
    assertThat(Steps.of("R")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("RR")).isEqualTo(Steps.DISCOVERED);
    assertThat(Steps.of("RRRRWWW")).isEqualTo(Steps.DISCOVERED);
    assertThat(Steps.of("RWW")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("WWWR")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("RWWWR")).isEqualTo(Steps.DISCOVERED);
  }
}
