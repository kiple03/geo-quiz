/**
 * The players who pressed Log out in this tab (ADR 0079): what the tab keeps of theirs is hidden
 * until they log in again. A login that ended by itself isn't noted, so their round stays.
 */
const KEY = 'geo-quiz.loggedOut';

function read(): string[] {
  try {
    const names: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function write(names: string[]) {
  try {
    if (names.length > 0) sessionStorage.setItem(KEY, JSON.stringify(names));
    else sessionStorage.removeItem(KEY);
  } catch {
    // No storage: then no round is kept either.
  }
}

/** Whether this player logged out here. Case doesn't matter, like logging in. */
export const hasLoggedOut = (username: string) => read().includes(username.toLowerCase());

export function noteLoggedOut(username: string) {
  if (!hasLoggedOut(username)) write([...read(), username.toLowerCase()]);
}

export function noteLoggedIn(username: string) {
  if (hasLoggedOut(username)) write(read().filter((name) => name !== username.toLowerCase()));
}
