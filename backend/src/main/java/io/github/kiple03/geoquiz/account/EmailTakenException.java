package io.github.kiple03.geoquiz.account;

/**
 * Confirming an address that another account confirmed first (ADR 0017). Only the mailbox's owner
 * can get it, by using the link. Answered with 409.
 */
public class EmailTakenException extends RuntimeException {

  public EmailTakenException() {
    super("Email address on another account");
  }
}
