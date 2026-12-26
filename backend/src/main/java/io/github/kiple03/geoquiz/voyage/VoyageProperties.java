package io.github.kiple03.geoquiz.voyage;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Where the voyage comes from (ADR 0068).
 *
 * @param dir the folder with {@code voyage.json} and its pictures, which is not in this public
 *     repository: it has the countries still to come. Empty: there is no voyage.
 */
@ConfigurationProperties("geoquiz.voyage")
record VoyageProperties(String dir) {

  VoyageProperties {
    dir = dir == null ? "" : dir.strip();
  }
}
