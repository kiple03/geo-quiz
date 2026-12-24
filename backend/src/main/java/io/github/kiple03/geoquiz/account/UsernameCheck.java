package io.github.kiple03.geoquiz.account;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * Reads usernames, one per line, and prints those a new account could not have. For {@code
 * deploy/names.sh}, which gives it the names that exist: the rules only stop new ones.
 */
final class UsernameCheck {

  private UsernameCheck() {}

  public static void main(String[] args) {
    new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))
        .lines()
        .filter(UsernameRules::isRefused)
        .forEach(System.out::println);
  }
}
