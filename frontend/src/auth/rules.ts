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
/** Whether an account can have this name. */
export const isUsername = (name: string) => USERNAME_PATTERN.test(name);
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes, so the server rejects longer passwords. */
const PASSWORD_MAX_BYTES = 72;

export const usernameHint = '3 to 20 characters: letters A–Z, digits, _ and -.';
export const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters. Spaces are allowed.`;

export function registerErrors({ username, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};
  if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'must be 3 to 20 characters: letters, digits, _ or -';
  }
  const passwordError = newPasswordProblem(password);
  if (passwordError) errors.password = passwordError;
  return errors;
}

/** What's wrong with a new password (registering, changing, resetting), if anything. */
export function newPasswordProblem(password: string): string | undefined {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return (
      `is too long: at most ${PASSWORD_MAX_BYTES} letters and digits, ` +
      'fewer with accents or other scripts'
    );
  }
  return undefined;
}

/**
 * Same as the server's `EmailAddress` (ADR 0017): the browser's own rule for
 * `<input type="email">`, with a dot in the domain, ASCII only, at most 254 characters.
 */
const EMAIL_PATTERN =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const EMAIL_MAX_LENGTH = 254;

/** What's wrong with an email address, if anything; the message follows the label. */
export function emailProblem(email: string): string | undefined {
  if (email === '') return 'is required';
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    return 'is not an email address';
  }
  return undefined;
}

/** Login only needs both fields: anything else wrong is a failed login. */
export function loginErrors({ username, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};
  if (!username) errors.username = 'is required';
  if (!password) errors.password = 'is required';
  return errors;
}
