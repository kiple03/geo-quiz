/** The longest name that fits on one line of a prompt at its full size ("São Tomé and Príncipe"). */
const FULL_SIZE_LETTERS = 22;

/**
 * `data-long` for a prompt's name: a wide round sets the few longer ones ("Saint Vincent
 * and the Grenadines") smaller, so they stay on one line too (game.css, ADR 0041).
 */
export const longName = (name: string): true | undefined =>
  name.length > FULL_SIZE_LETTERS || undefined;
