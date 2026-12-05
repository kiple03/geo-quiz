package io.github.kiple03.geoquiz.mail;

import java.util.Objects;

/**
 * A plain-text mail to one recipient (ADR 0017).
 *
 * @param to an address checked against {@code EmailAddress.PATTERN}, so it has no line breaks
 */
public record Mail(String to, String subject, String text) {

  public Mail {
    Objects.requireNonNull(to);
    Objects.requireNonNull(subject);
    Objects.requireNonNull(text);
  }
}
