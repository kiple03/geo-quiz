import type { Credentials } from '../data/auth';

/**
 * The account rules (ADR 0011), checked here before sending so the form can say what's
 * wrong at once. The server checks them again. Messages are written to follow the field
 * label ("Username must be ..."), like the server's.
 */

export type Field = keyof Credentials;
export type FieldErrors = Partial<Record<Field, string>>;

/** Same as the server's `USERNAME_PATTERN`. */
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,20}$/;
const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes, so the server rejects longer passwords. */
const PASSWORD_MAX_BYTES = 72;

export const usernameHint = '3 to 20 characters: letters A–Z, digits, _ and -.';
export const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters. Spaces are allowed.`;

export function registerErrors({ username, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};
  if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'must be 3 to 20 characters: letters, digits, _ or -';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  } else if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    errors.password =
      `is too long: at most ${PASSWORD_MAX_BYTES} letters and digits, ` +
      'fewer with accents or other scripts';
  }
  return errors;
}

/** Login only needs both fields: anything else wrong is a failed login. */
export function loginErrors({ username, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};
  if (!username) errors.username = 'is required';
  if (!password) errors.password = 'is required';
  return errors;
}
