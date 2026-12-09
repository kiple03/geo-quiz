import { apiFetch, unreachable } from './api';

/** The logged-in player's account, as the account screen shows it (ADR 0017). */
export interface AccountDetails {
  username: string;
  /** The confirmed address, or null. */
  email: string | null;
  /** An address waiting for its confirmation link, or null. */
  pendingEmail: string | null;
  /** When the account was registered, epoch milliseconds (ADR 0022). */
  createdAt: number;
  /** How many rounds the player has saved. */
  roundsSaved: number;
}

/**
 * Email addresses and passwords (ADR 0017): the account screen's calls, which need a
 * login, and the password reset and confirmation pages', which don't. An interface so
 * tests can pass their own; the app uses `accountApi`. Every call rejects with an
 * `ApiError`.
 */
export interface AccountApi {
  getAccount(): Promise<AccountDetails>;
  /** Sends a confirmation link to the address. A wrong password: 400 `password`. */
  setEmail(email: string, password: string): Promise<void>;
  /** Removes the confirmed address (and cancels a waiting one). */
  removeEmail(password: string): Promise<void>;
  /**
   * Other devices are logged out; this session goes on. A wrong current password: 400
   * `currentPassword`.
   */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Always resolves the same way, whether a mail was sent or not. */
  requestPasswordReset(account: string): Promise<void>;
  /** Sets a new password with a mail link's token, without logging in. */
  resetPassword(token: string, password: string): Promise<{ username: string }>;
  /** Makes the link's address the account's. 409 if another account has it. */
  confirmEmail(token: string): Promise<{ email: string }>;
}

export const accountApi: AccountApi = {
  async getAccount() {
    const body = await apiFetch('/account');
    if (
      isObject(body) &&
      typeof body.username === 'string' &&
      isNullableString(body.email) &&
      isNullableString(body.pendingEmail) &&
      typeof body.createdAt === 'string' &&
      !Number.isNaN(Date.parse(body.createdAt)) &&
      typeof body.roundsSaved === 'number'
    ) {
      return {
        username: body.username,
        email: body.email,
        pendingEmail: body.pendingEmail,
        createdAt: Date.parse(body.createdAt),
        roundsSaved: body.roundsSaved,
      };
    }
    throw unreachable(200);
  },
  async setEmail(email, password) {
    await apiFetch('/account/email', { method: 'POST', body: { email, password } });
  },
  async removeEmail(password) {
    await apiFetch('/account/email/remove', { method: 'POST', body: { password } });
  },
  async changePassword(currentPassword, newPassword) {
    await apiFetch('/account/password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
  },
  async requestPasswordReset(account) {
    await apiFetch('/auth/password-reset', { method: 'POST', body: { account } });
  },
  async resetPassword(token, password) {
    const body = await apiFetch('/auth/password-reset/confirm', {
      method: 'POST',
      body: { token, password },
    });
    if (isObject(body) && typeof body.username === 'string') return { username: body.username };
    throw unreachable(200);
  },
  async confirmEmail(token) {
    const body = await apiFetch('/auth/confirm-email', { method: 'POST', body: { token } });
    if (isObject(body) && typeof body.email === 'string') return { email: body.email };
    throw unreachable(200);
  },
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}
