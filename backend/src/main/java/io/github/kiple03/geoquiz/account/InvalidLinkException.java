package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Map;

/**
 * A mail link that is unknown, expired or used (ADR 0017): one answer for all, a 400 on the {@code
 * token} field.
 */
public class InvalidLinkException extends InvalidFieldsException {

  public InvalidLinkException() {
    super(Map.of("token", "has expired or was already used"));
  }
}
