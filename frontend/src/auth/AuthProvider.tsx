import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { authApi, type AuthApi, type SessionUser } from '../data/auth';
import { noteLoggedIn, noteLoggedOut } from './loggedOut';
import { AuthContext, type AuthContextValue, type AuthState } from './authContext';

/**
 * How long to wait for the first answer before going on without. The hosted site holds
 * requests while the backend restarts (ADR 0033), and a kept round waits for the answer.
 */
const PATIENCE_MS = 5000;

interface AuthProviderProps {
  children: ReactNode;
  /** Replaces the real API, e.g. in tests. Read once, when the provider mounts. */
  api?: AuthApi;
}

/**
 * Asks the API who is logged in when the app starts (ADR 0011), and keeps that up to
 * date as the player logs in and out. If the API can't be reached, the player is
 * `unavailable`: treated as logged out, with the account links hidden, and the provider
 * asks again each time the player returns to the tab. The same while the first answer takes
 * long; it still counts when it comes.
 */
export function AuthProvider({ children, api = authApi }: AuthProviderProps) {
  const [initialApi] = useState(api);
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  // A ref, so StrictMode's double effects don't ask twice.
  const started = useRef(false);

  // Asks who is logged in. The answer only counts while nothing newer is known: a login
  // that finished first wins.
  const checkSession = useCallback(() => {
    const settle = (next: AuthState) =>
      setState((current) =>
        current.status === 'loading' || current.status === 'unavailable' ? next : current,
      );
    return initialApi.getSession().then(
      (user) => {
        if (user) noteLoggedIn(user.username);
        settle(user ? { status: 'user', user } : { status: 'anonymous' });
      },
      () => settle({ status: 'unavailable' }),
    );
  }, [initialApi]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void checkSession();
  }, [checkSession]);

  const loading = state.status === 'loading';
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(
      () =>
        setState((current) => (current.status === 'loading' ? { status: 'unavailable' } : current)),
      PATIENCE_MS,
    );
    return () => clearTimeout(timer);
  }, [loading]);

  // The API may only have been down for a moment (e.g. the backend still starting in dev):
  // ask again when the player comes back to the tab, so the account links show up
  // without a reload.
  const unavailable = state.status === 'unavailable';
  useEffect(() => {
    if (!unavailable) return;
    let checking = false;
    const retry = () => {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      void checkSession().finally(() => (checking = false));
    };
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [unavailable, checkSession]);

  const value = useMemo<AuthContextValue>(() => {
    const loggedIn = (user: SessionUser) => {
      noteLoggedIn(user.username);
      setState({ status: 'user', user });
      return user;
    };
    return {
      state,
      register: (credentials) => initialApi.register(credentials).then(loggedIn),
      login: (credentials) => initialApi.login(credentials).then(loggedIn),
      logout: async () => {
        await initialApi.logout();
        // Before the state changes: what is drawn then asks for it (ADR 0079).
        if (state.status === 'user') noteLoggedOut(state.user.username);
        setState({ status: 'anonymous' });
      },
      deleteAccount: async (password) => {
        await initialApi.deleteAccount(password);
        setState({ status: 'anonymous' });
      },
      sessionExpired: () =>
        setState((current) => (current.status === 'user' ? { status: 'anonymous' } : current)),
    };
  }, [state, initialApi]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
