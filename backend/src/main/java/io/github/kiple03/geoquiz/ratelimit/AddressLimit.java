package io.github.kiple03.geoquiz.ratelimit;

import io.github.kiple03.geoquiz.ratelimit.RateLimitProperties.Limit;
import java.util.function.LongSupplier;

/**
 * A rate limit by client address (ADR 0015): a bucket per host (an IPv4 address or an IPv6 /64)
 * and, for IPv6, a looser one per /48 network, so switching between the /64s of one /48 gives at
 * most {@link #NETWORK_FACTOR} times the limit.
 */
public final class AddressLimit {

  /** How many hosts' worth of requests one IPv6 /48 may make. */
  static final int NETWORK_FACTOR = 16;

  private final RateLimit hosts;
  private final RateLimit networks;

  AddressLimit(Limit limit, LongSupplier nanoTime) {
    hosts = new RateLimit(limit, nanoTime);
    int networkCapacity =
        (int) Math.min((long) limit.capacity() * NETWORK_FACTOR, Integer.MAX_VALUE);
    networks = new RateLimit(new Limit(networkCapacity, limit.period()), nanoTime);
  }

  /**
   * Takes a token for the host and its network.
   *
   * @throws TooManyRequestsException if either is out of tokens; then neither is taken
   */
  public void take(ClientAddress address) {
    hosts.take(address.host());
    if (address.network() == null) return;
    try {
      networks.take(address.network());
    } catch (TooManyRequestsException e) {
      hosts.giveBack(address.host());
      throw e;
    }
  }

  /** Returns the tokens {@link #take} took, for a request that doesn't count. */
  public void giveBack(ClientAddress address) {
    hosts.giveBack(address.host());
    if (address.network() != null) networks.giveBack(address.network());
  }

  void clear() {
    hosts.clear();
    networks.clear();
  }
}
