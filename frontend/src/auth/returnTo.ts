import type { Location } from 'react-router';

/** Where to go after logging in or registering: the page the player came from. */
export interface ReturnTo {
  pathname: string;
  search: string;
  hash: string;
}

const AUTH_PATHS = new Set(['/login', '/register']);

/** Like the router: paths match regardless of case and a trailing slash (`/Login/`). */
const isAuthPath = (pathname: string) => AUTH_PATHS.has(pathname.toLowerCase().replace(/\/+$/, ''));

const MENU: ReturnTo = { pathname: '/', search: '', hash: '' };

/**
 * Router state for a link to the login or register screen. From one of those screens
 * (e.g. "Register" on the login screen), it passes on where the player came from.
 */
export function authLinkState(location: Location): { from: ReturnTo } {
  if (isAuthPath(location.pathname)) return { from: returnTo(location) };
  const { pathname, search, hash } = location;
  return { from: { pathname, search, hash } };
}

/** The page to go back to, from the router state; the menu if there is none. */
export function returnTo(location: Location): ReturnTo {
  const from: unknown = (location.state as { from?: unknown } | null)?.from;
  if (
    typeof from === 'object' &&
    from !== null &&
    'pathname' in from &&
    typeof from.pathname === 'string' &&
    from.pathname.startsWith('/') &&
    !isAuthPath(from.pathname)
  ) {
    const { search, hash } = from as Partial<ReturnTo>;
    return {
      pathname: from.pathname,
      search: typeof search === 'string' ? search : '',
      hash: typeof hash === 'string' ? hash : '',
    };
  }
  return MENU;
}

/**
 * Router state for the navigation back after logging in or registering, so the page
 * knows the player just did (e.g. the game shows a kept round again to save it).
 */
export const BACK_FROM_AUTH = { backFromAuth: true } as const;

/** Whether the player just came back here from logging in or registering. */
export function isBackFromAuth(location: Location): boolean {
  return (location.state as { backFromAuth?: unknown } | null)?.backFromAuth === true;
}
