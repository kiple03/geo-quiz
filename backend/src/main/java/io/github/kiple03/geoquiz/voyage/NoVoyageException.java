package io.github.kiple03.geoquiz.voyage;

/** The site has no voyage today: none yet, not begun, or over. Answered with 404. */
class NoVoyageException extends RuntimeException {

  NoVoyageException() {
    super("There is no voyage today");
  }
}
