package io.github.kiple03.geoquiz.account;

/** Registering a username that exists already, also with different case. Answered with 409. */
public class UsernameTakenException extends RuntimeException {

  public UsernameTakenException(String username) {
    super("Username taken: " + username);
  }
}
