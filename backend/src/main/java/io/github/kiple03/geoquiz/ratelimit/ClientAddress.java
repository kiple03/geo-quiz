package io.github.kiple03.geoquiz.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.HexFormat;

/**
 * The client address an address limit is keyed on (ADR 0015): the connection's address, never a
 * header the client could write itself. Behind the hosted site's proxy, Tomcat puts the player's
 * address there (ADR 0033, {@code application-prod.properties}).
 *
 * @param host one client: an IPv4 address, or an IPv6 /64 block, which one home or phone usually
 *     gets whole
 * @param network for IPv6, the /48 block around it: one person can hold a whole /48 (some providers
 *     and free tunnel brokers hand them out) and switch between its /64s, so it gets a looser limit
 *     of its own. Null for IPv4.
 */
public record ClientAddress(String host, String network) {

  /** Requests whose connector reports no address share one key. */
  static final String UNKNOWN = "unknown";

  public static ClientAddress of(HttpServletRequest request) {
    return of(request.getRemoteAddr());
  }

  static ClientAddress of(String address) {
    if (address == null || address.isEmpty()) return new ClientAddress(UNKNOWN, null);
    InetAddress parsed;
    try {
      parsed = InetAddress.ofLiteral(address);
    } catch (IllegalArgumentException e) {
      return new ClientAddress(address, null); // Not an IP literal: its own key.
    }
    if (parsed instanceof Inet6Address) {
      byte[] bytes = parsed.getAddress();
      return new ClientAddress(prefix(bytes, 64), prefix(bytes, 48));
    }
    return new ClientAddress(parsed.getHostAddress(), null);
  }

  private static String prefix(byte[] address, int bits) {
    return HexFormat.of().formatHex(address, 0, bits / 8) + "/" + bits;
  }
}
