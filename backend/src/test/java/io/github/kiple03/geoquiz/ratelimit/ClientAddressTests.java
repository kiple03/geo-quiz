package io.github.kiple03.geoquiz.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/** The key a client address gives a rate limit (ADR 0015). */
class ClientAddressTests {

  @Test
  void anIpv4AddressIsItsOwnKey() {
    assertThat(ClientAddress.key("203.0.113.7")).isEqualTo("203.0.113.7");
  }

  @Test
  void ipv6AddressesInOneSlash64ShareAKey() {
    String key = ClientAddress.key("2001:db8:85a3:1:2:3:4:5");

    assertThat(ClientAddress.key("2001:db8:85a3:1::ffff")).isEqualTo(key);
    assertThat(ClientAddress.key("2001:db8:85a3:2::1")).isNotEqualTo(key);
  }

  @Test
  void anIpv4MappedIpv6AddressIsTheIpv4Address() {
    assertThat(ClientAddress.key("::ffff:203.0.113.7")).isEqualTo("203.0.113.7");
  }

  @Test
  void somethingThatIsNotAnAddressIsKeptAsItIs() {
    assertThat(ClientAddress.key("not-an-address")).isEqualTo("not-an-address");
  }

  @Test
  void forwardedHeadersAreIgnored() {
    MockHttpServletRequest request = new MockHttpServletRequest();
    request.setRemoteAddr("203.0.113.7");
    request.addHeader("X-Forwarded-For", "198.51.100.1");
    request.addHeader("Forwarded", "for=198.51.100.1");

    assertThat(ClientAddress.of(request)).isEqualTo("203.0.113.7");
  }
}
