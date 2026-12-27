package io.github.kiple03.geoquiz.account;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The site's one admin account (ADR 0071): an ordinary account, made for it, that may also read the
 * statistics.
 *
 * @param accountId its id in {@code users}, not its name: a deleted account's name can be
 *     registered again. Not set: nobody.
 */
@ConfigurationProperties("geoquiz.admin")
public record AdminProperties(Long accountId) {

  /** Whether that account is the admin's. */
  public boolean isAdmin(long id) {
    return accountId != null && accountId == id;
  }
}
