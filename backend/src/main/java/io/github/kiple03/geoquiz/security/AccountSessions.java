package io.github.kiple03.geoquiz.security;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** An account's stored login sessions (ADR 0033). */
@Component
public class AccountSessions {

  private final JdbcClient jdbc;

  AccountSessions(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /**
   * Removes every session of a deleted account. They would end on their next request anyway ({@link
   * SessionAccountFilter}), but until then, or their 7-day timeout, their rows would keep the
   * username of an account that is gone (ADR 0016: nothing is kept).
   *
   * @param username as stored in {@code users}
   */
  public void deleteAll(String username) {
    jdbc.sql("DELETE FROM spring_session WHERE principal_name = :name")
        .param("name", username)
        .update();
  }
}
