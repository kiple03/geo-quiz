package io.github.kiple03.geoquiz.progress;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.round.GameModes;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

class GlobeGameTests {

  @Test
  void everyModeIsOnOneGlobe() {
    assertThat(Arrays.stream(GlobeGame.values()).flatMap(game -> game.modes.stream()))
        .containsExactlyInAnyOrderElementsOf(GameModes.IDS);
  }

  @Test
  void aRightAnswerIsAStepOnAndAMissAStepBack() {
    assertThat(Steps.of("")).isEqualTo(Steps.NOT_YET);
    assertThat(Steps.of("R")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("RR")).isEqualTo(Steps.DISCOVERED);
    // No credit is saved up past discovered, and no debt below not yet.
    assertThat(Steps.of("RRRRW")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("RRRRWW")).isEqualTo(Steps.NOT_YET);
    assertThat(Steps.of("WWWR")).isEqualTo(Steps.SPOTTED);
    assertThat(Steps.of("RWRR")).isEqualTo(Steps.DISCOVERED);
  }
}
