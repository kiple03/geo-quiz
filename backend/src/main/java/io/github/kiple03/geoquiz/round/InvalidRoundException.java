package io.github.kiple03.geoquiz.round;

import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Map;

/**
 * A round that fails {@link RoundRules}, or another request about rounds with an invalid field
 * (e.g. an unknown page cursor). Answered with 400 and the invalid fields.
 */
public class InvalidRoundException extends InvalidFieldsException {

  InvalidRoundException(Map<String, String> errors) {
    super(errors);
  }
}
