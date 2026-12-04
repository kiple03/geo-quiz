/**
 * Router state for the main menu after the player deleted their account (ADR 0016): the
 * menu then says so.
 */
export const ACCOUNT_DELETED = { accountDeleted: true } as const;

export function isAccountDeleted(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'accountDeleted' in state &&
    state.accountDeleted === true
  );
}
