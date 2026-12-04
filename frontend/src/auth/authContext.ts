import { createContext, useContext } from 'react';
import type { Credentials, SessionUser } from '../data/auth';

/**
 * Who is playing (ADR 0011). `unavailable`: the API couldn't be reached at startup, so
 * the account links are hidden; the game works the same without it.
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'anonymous' }
  | { status: 'user'; user: SessionUser };

export interface AuthContextValue {
  state: AuthState;
  /** Each rejects with an `ApiError` and leaves the state as it was. */
  register: (credentials: Credentials) => Promise<SessionUser>;
  login: (credentials: Credentials) => Promise<SessionUser>;
  logout: () => Promise<void>;
  /**
   * Deletes the account (ADR 0016); the player is then logged out. Rejects with an
   * `ApiError` and leaves the state as it was, also on a wrong password.
   */
  deleteAccount: (password: string) => Promise<void>;
  /**
   * The API answered 401 to a call that needs a login: the session ended on the server
   * (e.g. it timed out). The player is shown as logged out, so they can log in again.
   */
  sessionExpired: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/** The player's account state and actions. Use inside `<AuthProvider>`. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
