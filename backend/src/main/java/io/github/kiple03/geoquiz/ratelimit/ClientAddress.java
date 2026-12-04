package io.github.kiple03.geoquiz.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.HexFormat;

/**
 * The client address a rate limit is keyed on (ADR 0015): the connection's address, never a header
 * the client could write itself. Behind a trusted proxy, Tomcat puts the player's address there
 * (hosting step). IPv6 addresses are grouped by their /64 block, which one home or phone usually
 * gets whole.
 */
public final class ClientAddress {

  private ClientAddress() {}

  public static String of(HttpServletRequest request) {
    return key(request.getRemoteAddr());
  }

  static String key(String address) {
    InetAddress parsed;
    try {
      parsed = InetAddress.ofLiteral(address);
    } catch (IllegalArgumentException e) {
      return address; // Not an IP literal (e.g. a Unix socket): its own key.
    }
    if (parsed instanceof Inet6Address) {
      return HexFormat.of().formatHex(parsed.getAddress(), 0, 8) + "/64";
    }
    return parsed.getHostAddress();
  }
}
