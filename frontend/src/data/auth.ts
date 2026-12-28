import { apiFetch, unreachable } from './api';

/** The logged-in player, as the API returns it (ADR 0011). */
export interface SessionUser {
  username: string;
  /** The site's admin (ADR 0071), who may open the statistics. The server checks it there. */
  admin?: boolean;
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
  /**
   * Deletes the logged-in player's account with their rounds, and ends the session
   * (ADR 0016). A wrong password rejects with a 400 and `fieldErrors.password`.
   */
  deleteAccount(password: string): Promise<void>;
}

/** Whether the server has been told, or is being told, that the site was opened. */
let visitTold = false;

export const authApi: AuthApi = {
  async getSession() {
    // Asked when the site opens: the server counts it as a visit (ADR 0070). Asked again while
    // that one may still be answered, it is the same visit.
    const isVisit = !visitTold;
    visitTold = true;
    const body = await apiFetch(isVisit ? '/session?visit=true' : '/session').catch(
      (error: unknown) => {
        if (isVisit) visitTold = false;
        throw error;
      },
    );
    if (typeof body === 'object' && body !== null && 'user' in body) {
      if (body.user === null) return null;
      if (isUser(body.user)) return sessionUser(body.user);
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
  async deleteAccount(password) {
    await apiFetch('/account/delete', { method: 'POST', body: { password } });
    // Like logging out: the session and its token cookie are gone, so get the next one.
    await apiFetch('/session').catch(() => undefined);
  },
};

/** Posts the credentials. An answer without a username didn't come from the API. */
async function postForUser(path: string, { username, password }: Credentials) {
  const body = await apiFetch(path, { method: 'POST', body: { username, password } });
  if (!isUser(body)) throw unreachable(200);
  return sessionUser(body);
}

const sessionUser = ({ username, admin }: SessionUser): SessionUser =>
  admin === true ? { username, admin } : { username };

function isUser(value: unknown): value is SessionUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    'username' in value &&
    typeof value.username === 'string'
  );
}
