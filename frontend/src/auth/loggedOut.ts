/**
 * The players who pressed Log out in this browser (ADR 0079): what it keeps of theirs is hidden
 * until they log in again. A login that ended by itself isn't noted, so their round stays. For
 * every tab, like the login itself.
 */
const KEY = 'geo-quiz.loggedOut';

/** What storage didn't take (blocked or full): it holds for as long as the page is open. */
let unstored: string[] | undefined;

function read(): string[] {
  if (unstored) return unstored;
  try {
    const names: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function write(names: string[]) {
  try {
    if (names.length > 0) localStorage.setItem(KEY, JSON.stringify(names));
    else localStorage.removeItem(KEY);
    unstored = undefined;
  } catch {
    unstored = names;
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
