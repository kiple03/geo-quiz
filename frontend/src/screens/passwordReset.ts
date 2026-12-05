/**
 * Router state for the login screen after a password reset (ADR 0017): it says so and
 * fills in the username.
 */
export function passwordResetState(username: string) {
  return { passwordResetFor: username };
}

/** The username whose password was just reset, from the router state. */
export function passwordResetFor(state: unknown): string | null {
  if (
    typeof state === 'object' &&
    state !== null &&
    'passwordResetFor' in state &&
    typeof state.passwordResetFor === 'string'
  ) {
    return state.passwordResetFor;
  }
  return null;
}
