package io.github.kiple03.geoquiz.voyage;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Where the voyage comes from (ADR 0068).
 *
 * @param dir the folder with {@code voyage.json} and its pictures, which is not in this public
 *     repository: it has the countries still to come. Empty: there is no voyage.
 * @param heartbeatUrl what {@link VoyageWatch} calls; empty: nothing. As good as a password, so
 *     never logged.
 * @param tryOut whether a voyage without a start is taken, as one that ends today
 */
@ConfigurationProperties("geoquiz.voyage")
record VoyageProperties(String dir, String heartbeatUrl, boolean tryOut) {

  VoyageProperties {
    dir = dir == null ? "" : dir.strip();
    heartbeatUrl = heartbeatUrl == null ? "" : heartbeatUrl.strip();
  }
}
