package io.github.kiple03.geoquiz.ratelimit;

import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.kiple03.geoquiz.ratelimit.RateLimitProperties.Limit;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** Address limits (ADR 0015): per host, and per IPv6 /48 network with a looser cap. */
class AddressLimitTests {

  /** One request per host an hour; the clock never moves. */
  private final AddressLimit limit = new AddressLimit(new Limit(1, Duration.ofHours(1)), () -> 0L);

  /** A /64 in the 2001:db8:85a3::/48 network. */
  private static ClientAddress host(int n) {
    return ClientAddress.of("2001:db8:85a3:" + Integer.toHexString(n) + "::1");
  }

  @Test
  void eachHostHasItsOwnLimit() {
    limit.take(ClientAddress.of("203.0.113.7"));

    assertThatThrownBy(() -> limit.take(ClientAddress.of("203.0.113.7")))
        .isInstanceOf(TooManyRequestsException.class);
    assertThatNoException().isThrownBy(() -> limit.take(ClientAddress.of("203.0.113.8")));
  }

  @Test
  void switchingSlash64sWithinASlash48GivesAtMostTheNetworkFactor() {
    for (int i = 0; i < AddressLimit.NETWORK_FACTOR; i++) limit.take(host(i));

    assertThatThrownBy(() -> limit.take(host(AddressLimit.NETWORK_FACTOR)))
        .isInstanceOf(TooManyRequestsException.class);
    // Another /48 is not affected.
    assertThatNoException().isThrownBy(() -> limit.take(ClientAddress.of("2001:db8:85a4::1")));
  }

  @Test
  void aRefusalByTheNetworkTakesNoHostToken() {
    for (int i = 0; i < AddressLimit.NETWORK_FACTOR; i++) limit.take(host(i));
    ClientAddress fresh = host(AddressLimit.NETWORK_FACTOR);
    assertThatThrownBy(() -> limit.take(fresh)).isInstanceOf(TooManyRequestsException.class);

    // Once the network has room again, the host still has its token.
    limit.giveBack(host(0));
    assertThatNoException().isThrownBy(() -> limit.take(fresh));
  }

  @Test
  void aHugeCapacityCapsTheNetworkInsteadOfOverflowing() {
    ClientAddress address = host(0);
    AddressLimit huge =
        new AddressLimit(new Limit(Integer.MAX_VALUE, Duration.ofHours(1)), () -> 0L);

    assertThatNoException().isThrownBy(() -> huge.take(address));
  }

  @Test
  void givingBackReturnsBothTokens() {
    ClientAddress address = host(0);
    limit.take(address);
    limit.giveBack(address);

    assertThatNoException().isThrownBy(() -> limit.take(address));
  }
}
