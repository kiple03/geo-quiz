import { apiFetch, unreachable } from './api';

/** The logged-in player, as the API returns it (ADR 0011). */
export interface SessionUser {
  username: string;
}

export interface Credentials {
  username: string;
  password: string;
}

/**
 * The account endpoints (ADR 0011). An interface so tests can pass their own (like
 * `fixtureLoaders` for the datasets); the app uses `authApi`. Every call rejects with
 * an `ApiError`.
 */
export interface AuthApi {
  /** Who is logged in, or null. Also sets the CSRF cookie. */
  getSession(): Promise<SessionUser | null>;
  /** Creates the account and logs it in. */
  register(credentials: Credentials): Promise<SessionUser>;
  /** Logs in; the username ignores case, the answer has the stored spelling. */
  login(credentials: Credentials): Promise<SessionUser>;
  /** Ends the session. */
  logout(): Promise<void>;
}

export const authApi: AuthApi = {
  async getSession() {
    const body = await apiFetch('/session');
    if (typeof body === 'object' && body !== null && 'user' in body) {
      if (body.user === null) return null;
      if (isUser(body.user)) return { username: body.user.username };
    }
    throw unreachable(200);
  },
  register: (credentials) => postForUser('/auth/register', credentials),
  login: (credentials) => postForUser('/auth/login', credentials),
  async logout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    // Logging out clears the token cookie. Get the next one now; if that fails,
    // `apiFetch` gets one before the next POST instead.
    await apiFetch('/session').catch(() => undefined);
  },
};

/** Posts the credentials. An answer without a username didn't come from the API. */
async function postForUser(path: string, { username, password }: Credentials) {
  const body = await apiFetch(path, { method: 'POST', body: { username, password } });
  if (!isUser(body)) throw unreachable(200);
  return { username: body.username };
}

function isUser(value: unknown): value is SessionUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    'username' in value &&
    typeof value.username === 'string'
  );
}
