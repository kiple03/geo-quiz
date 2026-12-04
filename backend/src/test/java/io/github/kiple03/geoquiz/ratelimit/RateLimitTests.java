package io.github.kiple03.geoquiz.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import io.github.kiple03.geoquiz.ratelimit.RateLimitProperties.Limit;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Token buckets per key (ADR 0015), on a clock the test moves. */
class RateLimitTests {

  private final AtomicLong nanos = new AtomicLong(1_000_000_000L);

  /** 3 at once, one more every minute. */
  private final RateLimit limit = new RateLimit(new Limit(3, Duration.ofMinutes(3)), nanos::get);

  private void advance(Duration duration) {
    nanos.addAndGet(duration.toNanos());
  }

  private TooManyRequestsException refused(String key) {
    return catchThrowableOfType(TooManyRequestsException.class, () -> limit.take(key));
  }

  private void takeAll(String key) {
    for (int i = 0; i < 3; i++) limit.take(key);
  }

  @Test
  void allowsTheCapacityThenRefusesUntilTheNextToken() {
    takeAll("a");

    TooManyRequestsException refusal = refused("a");
    assertThat(refusal).isNotNull();
    assertThat(refusal.retryAfterSeconds()).isEqualTo(60);
  }

  @Test
  void refillsGraduallyOverThePeriod() {
    takeAll("a");
    advance(Duration.ofSeconds(40));
    assertThat(refused("a").retryAfterSeconds()).isEqualTo(20);

    advance(Duration.ofSeconds(20));
    assertThatNoException().isThrownBy(() -> limit.take("a"));
    assertThat(refused("a")).isNotNull();
  }

  @Test
  void eachKeyHasItsOwnBucket() {
    takeAll("a");

    assertThatNoException().isThrownBy(() -> takeAll("b"));
    assertThat(refused("a")).isNotNull();
  }

  @Test
  void aTokenGivenBackCanBeTakenAgain() {
    takeAll("a");
    limit.giveBack("a");

    assertThatNoException().isThrownBy(() -> limit.take("a"));
    assertThat(refused("a")).isNotNull();
  }

  @Test
  void givingBackNeverGoesAboveTheCapacity() {
    for (int i = 0; i < 5; i++) limit.giveBack("a");

    takeAll("a");
    assertThat(refused("a")).isNotNull();
  }

  @Test
  void aBucketUnusedForThePeriodIsFullAgain() {
    takeAll("a");
    advance(Duration.ofMinutes(3));

    assertThatNoException().isThrownBy(() -> takeAll("a"));
    assertThat(refused("a")).isNotNull();
  }

  @Test
  void clearForgetsEveryBucket() {
    takeAll("a");
    limit.clear();

    assertThatNoException().isThrownBy(() -> takeAll("a"));
  }

  @Test
  void retryAfterIsInWholeSecondsRoundedUpAndAtLeastOne() {
    assertThat(new TooManyRequestsException(Duration.ofMillis(1500)).retryAfterSeconds())
        .isEqualTo(2);
    assertThat(new TooManyRequestsException(Duration.ofSeconds(60)).retryAfterSeconds())
        .isEqualTo(60);
    assertThat(new TooManyRequestsException(Duration.ofNanos(1)).retryAfterSeconds()).isEqualTo(1);
    assertThat(new TooManyRequestsException(Duration.ZERO).retryAfterSeconds()).isEqualTo(1);
  }
}
