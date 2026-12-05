package io.github.kiple03.geoquiz.account;

/**
 * The logged-in player's account was deleted while their request ran (ADR 0016), e.g. a round saved
 * at the same time from another tab. Answered like a missing login: 401.
 */
public class AccountGoneException extends RuntimeException {

  public AccountGoneException(long userId) {
    super("Account " + userId + " no longer exists");
  }
}
