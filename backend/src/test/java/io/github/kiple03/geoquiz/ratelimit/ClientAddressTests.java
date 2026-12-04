package io.github.kiple03.geoquiz.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/** The keys a client address gives the address limits (ADR 0015). */
class ClientAddressTests {

  @Test
  void anIpv4AddressIsItsOwnHostWithNoNetwork() {
    assertThat(ClientAddress.of("203.0.113.7")).isEqualTo(new ClientAddress("203.0.113.7", null));
  }

  @Test
  void ipv6AddressesInOneSlash64ShareAHost() {
    ClientAddress address = ClientAddress.of("2001:db8:85a3:1:2:3:4:5");

    assertThat(ClientAddress.of("2001:db8:85a3:1::ffff")).isEqualTo(address);
    assertThat(ClientAddress.of("2001:db8:85a3:2::1").host()).isNotEqualTo(address.host());
  }

  @Test
  void ipv6AddressesInOneSlash48ShareANetwork() {
    ClientAddress address = ClientAddress.of("2001:db8:85a3:1::1");

    assertThat(address.network()).isEqualTo("20010db885a3/48");
    assertThat(ClientAddress.of("2001:db8:85a3:ffff::1").network()).isEqualTo(address.network());
    assertThat(ClientAddress.of("2001:db8:85a4:1::1").network()).isNotEqualTo(address.network());
  }

  @Test
  void anIpv4MappedIpv6AddressIsTheIpv4Address() {
    assertThat(ClientAddress.of("::ffff:203.0.113.7"))
        .isEqualTo(new ClientAddress("203.0.113.7", null));
  }

  @Test
  void somethingThatIsNotAnAddressIsKeptAsItIs() {
    assertThat(ClientAddress.of("not-an-address"))
        .isEqualTo(new ClientAddress("not-an-address", null));
  }

  @Test
  void noAddressAtAllIsOneSharedKey() {
    ClientAddress unknown = new ClientAddress(ClientAddress.UNKNOWN, null);
    assertThat(ClientAddress.of((String) null)).isEqualTo(unknown);
    assertThat(ClientAddress.of("")).isEqualTo(unknown);
  }

  @Test
  void forwardedHeadersAreIgnored() {
    MockHttpServletRequest request = new MockHttpServletRequest();
    request.setRemoteAddr("203.0.113.7");
    request.addHeader("X-Forwarded-For", "198.51.100.1");
    request.addHeader("Forwarded", "for=198.51.100.1");

    assertThat(ClientAddress.of(request).host()).isEqualTo("203.0.113.7");
  }
}
