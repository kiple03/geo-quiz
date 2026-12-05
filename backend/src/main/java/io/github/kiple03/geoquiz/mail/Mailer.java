package io.github.kiple03.geoquiz.mail;

/**
 * Sends mail (ADR 0017). {@link #send} returns at once: the mail goes out in the background, so a
 * request never waits for the mail server, and a failure is only logged. Tests replace it with one
 * that records the mail.
 */
public interface Mailer {

  void send(Mail mail);
}
