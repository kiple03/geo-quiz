package io.github.kiple03.geoquiz.web;

import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.transaction.CannotCreateTransactionException;

/** Which errors mean the database is unavailable for now: answered 503 (try again later). */
public final class DatabaseErrors {

  private DatabaseErrors() {}

  /**
   * Unreachable, or failed in a way worth retrying. A transaction that couldn't start (e.g. no
   * connection for a {@code @Transactional} repository method) counts: it isn't a {@code
   * DataAccessException}, but it has the same cause.
   */
  public static boolean isUnavailable(Throwable e) {
    return e instanceof DataAccessResourceFailureException
        || e instanceof TransientDataAccessException
        || e instanceof CannotCreateTransactionException;
  }
}
