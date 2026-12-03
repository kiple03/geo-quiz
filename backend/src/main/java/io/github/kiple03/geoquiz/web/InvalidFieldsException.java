package io.github.kiple03.geoquiz.web;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * A request with invalid fields that Bean Validation can't see, e.g. a value that isn't in the
 * country data. Answered with 400 and the fields under {@code errors}, like a Bean Validation
 * failure ({@link ApiExceptionHandler}).
 */
public class InvalidFieldsException extends RuntimeException {

  private final Map<String, String> errors;

  public InvalidFieldsException(Map<String, String> errors) {
    super("Invalid fields: " + errors);
    this.errors = Collections.unmodifiableMap(new LinkedHashMap<>(errors));
  }

  /** Message by field name, e.g. {@code answers[2].targetId → is not a country}. */
  public Map<String, String> errors() {
    return errors;
  }
}
