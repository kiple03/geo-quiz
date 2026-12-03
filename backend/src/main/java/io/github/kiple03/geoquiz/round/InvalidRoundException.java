package io.github.kiple03.geoquiz.round;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * A round that fails {@link RoundRules}, or another request about rounds with an invalid field
 * (e.g. an unknown page cursor). Answered with 400 and the invalid fields.
 */
public class InvalidRoundException extends RuntimeException {

  private final Map<String, String> errors;

  InvalidRoundException(Map<String, String> errors) {
    super("Invalid round: " + errors);
    this.errors = Collections.unmodifiableMap(new LinkedHashMap<>(errors));
  }

  /** Message by field name, e.g. {@code answers[2].targetId → is not a country}. */
  public Map<String, String> errors() {
    return errors;
  }
}
