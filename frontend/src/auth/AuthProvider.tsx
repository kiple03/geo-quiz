import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { authApi, type AuthApi, type SessionUser } from '../data/auth';
import { AuthContext, type AuthContextValue, type AuthState } from './authContext';

interface AuthProviderProps {
  children: ReactNode;
  /** Replaces the real API, e.g. in tests. Read once, when the provider mounts. */
  api?: AuthApi;
}

/**
 * Asks the API who is logged in, once, when the app starts (ADR 0011), and keeps that
 * up to date as the player logs in and out. If the API can't be reached, the player is
 * `unavailable`: treated as logged out, with the account links hidden.
 */
export function AuthProvider({ children, api = authApi }: AuthProviderProps) {
  const [initialApi] = useState(api);
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  // A ref, so StrictMode's double effects don't ask twice.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Only while still loading: a login that finished first is newer.
    const settle = (next: AuthState) =>
      setState((current) => (current.status === 'loading' ? next : current));
    initialApi.getSession().then(
      (user) => settle(user ? { status: 'user', user } : { status: 'anonymous' }),
      () => settle({ status: 'unavailable' }),
    );
  }, [initialApi]);

  const value = useMemo<AuthContextValue>(() => {
    const loggedIn = (user: SessionUser) => {
      setState({ status: 'user', user });
      return user;
    };
    return {
      state,
      register: (credentials) => initialApi.register(credentials).then(loggedIn),
      login: (credentials) => initialApi.login(credentials).then(loggedIn),
      logout: async () => {
        await initialApi.logout();
        setState({ status: 'anonymous' });
      },
    };
  }, [state, initialApi]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
