package io.github.kiple03.geoquiz.stats;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Who may see the statistics page (ADR 0071).
 *
 * @param ownerId the account's id in {@code users}, not its name: a deleted account's name can be
 *     registered again. Not set: nobody.
 */
@ConfigurationProperties("geoquiz.statistics")
public record StatisticsProperties(Long ownerId) {

  /** Whether that account is the owner's. */
  public boolean isOwner(long accountId) {
    return ownerId != null && ownerId == accountId;
  }
}
