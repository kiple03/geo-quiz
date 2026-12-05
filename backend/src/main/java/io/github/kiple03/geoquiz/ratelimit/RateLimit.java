package io.github.kiple03.geoquiz.ratelimit;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.TimeMeter;
import io.github.kiple03.geoquiz.ratelimit.RateLimitProperties.Limit;
import java.time.Duration;
import java.util.function.LongSupplier;

/**
 * One rate limit (ADR 0015): a token bucket per key (a client address, a username), in memory.
 * {@link #take} before the work, {@link #giveBack} when the request turned out not to count.
 */
public final class RateLimit {

  /** Buckets kept at most per limit, so many keys can't use up the memory. */
  static final int MAX_KEYS = 50_000;

  private final Limit limit;
  private final TimeMeter time;
  private final Cache<String, Bucket> buckets;

  /** {@code nanoTime}: a monotonic clock in nanoseconds, {@code System::nanoTime} but in tests. */
  RateLimit(Limit limit, LongSupplier nanoTime) {
    this.limit = limit;
    this.time =
        new TimeMeter() {
          @Override
          public long currentTimeNanos() {
            return nanoTime.getAsLong();
          }

          @Override
          public boolean isWallClockBased() {
            return false;
          }
        };
    // An unused bucket is dropped once it would be full again: dropping it then changes nothing.
    this.buckets =
        Caffeine.newBuilder()
            .maximumSize(MAX_KEYS)
            .expireAfterAccess(limit.period())
            .ticker(nanoTime::getAsLong)
            .build();
  }

  /**
   * Takes a token from the key's bucket.
   *
   * @throws TooManyRequestsException if it is empty, with the time until the next token
   */
  public void take(String key) {
    ConsumptionProbe probe = bucket(key).tryConsumeAndReturnRemaining(1);
    if (!probe.isConsumed()) {
      throw new TooManyRequestsException(Duration.ofNanos(probe.getNanosToWaitForRefill()));
    }
  }

  /** Returns a token taken by {@link #take}, for a request that doesn't count. */
  public void giveBack(String key) {
    bucket(key).addTokens(1);
  }

  /** Forgets the key's bucket: its next request finds it full. */
  public void forget(String key) {
    buckets.invalidate(key);
  }

  /** Forgets every bucket. */
  void clear() {
    buckets.invalidateAll();
  }

  private Bucket bucket(String key) {
    return buckets.get(
        key,
        k ->
            Bucket.builder()
                .addLimit(bandwidth ->
                    bandwidth
                        .capacity(limit.capacity())
                        .refillGreedy(limit.capacity(), limit.period()))
                .withCustomTimePrecision(time)
                .build());
  }
}
