package io.github.kiple03.geoquiz.account;

import java.util.regex.Pattern;

/**
 * The email addresses an account can have (ADR 0017): the browser's own rule for {@code <input
 * type="email">}, with a dot in the domain, at most 254 characters. ASCII only, so it has no line
 * breaks (safe in a mail header), and lower-casing it in Java and in PostgreSQL gives the same. The
 * frontend checks the same rule.
 */
public final class EmailAddress {

  private EmailAddress() {}

  public static final int MAX_LENGTH = 254;

  public static final String PATTERN =
      "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
          + "(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$";

  private static final Pattern COMPILED = Pattern.compile(PATTERN);

  public static boolean isValid(String address) {
    return address.length() <= MAX_LENGTH && COMPILED.matcher(address).matches();
  }
}
