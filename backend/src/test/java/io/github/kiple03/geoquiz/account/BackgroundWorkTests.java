package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/** The real one, which the tests over HTTP replace. */
@Timeout(10)
class BackgroundWorkTests {

  @Test
  void theCallerDoesNotWaitAndClosingDoes() throws InterruptedException {
    CountDownLatch callerWentOn = new CountDownLatch(1);
    AtomicBoolean done = new AtomicBoolean();
    BackgroundWork background = new BackgroundWork();

    background.run(() -> {
      try {
        callerWentOn.await();
      } catch (InterruptedException e) {
        throw new IllegalStateException(e);
      }
      done.set(true);
    });
    assertThat(done).isFalse();
    callerWentOn.countDown();
    background.close();

    assertThat(done).isTrue();
  }

  @Test
  void workThatFailsDoesNotStopTheNext() throws InterruptedException {
    AtomicBoolean done = new AtomicBoolean();
    BackgroundWork background = new BackgroundWork();

    background.run(() -> {
      throw new IllegalStateException("fails on purpose");
    });
    background.run(() -> done.set(true));
    background.close();

    assertThat(done).isTrue();
  }
}
