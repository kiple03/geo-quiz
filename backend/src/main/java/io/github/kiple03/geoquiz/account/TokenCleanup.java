package io.github.kiple03.geoquiz.account;

import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Deletes what is left over every hour: expired mail links (ADR 0017), so an address that was never
 * confirmed isn't kept, and login sessions of deleted accounts (ADR 0033). Neither can be used any
 * more; this only removes the rows.
 */
@Configuration
@EnableScheduling
class TokenCleanup {

  private static final Logger log = LoggerFactory.getLogger(TokenCleanup.class);

  private final AccountTokens tokens;

  private final AccountService accounts;

  TokenCleanup(AccountTokens tokens, AccountService accounts) {
    this.tokens = tokens;
    this.accounts = accounts;
  }

  @Scheduled(initialDelay = 5, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
  void deleteExpired() {
    try {
      int deleted = tokens.deleteExpired();
      if (deleted > 0) log.info("Deleted {} expired mail links", deleted);
    } catch (RuntimeException e) {
      log.warn("Could not delete expired mail links; trying again in an hour", e);
    }
  }

  @Scheduled(initialDelay = 5, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
  void deleteLeftoverSessions() {
    try {
      int deleted = accounts.deleteLeftoverSessions();
      if (deleted > 0) log.info("Deleted {} sessions of deleted accounts", deleted);
    } catch (RuntimeException e) {
      log.warn("Could not delete sessions of deleted accounts; trying again in an hour", e);
    }
  }
}
