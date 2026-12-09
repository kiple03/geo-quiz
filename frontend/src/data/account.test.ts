import { accountApi } from './account';

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const noContent = (status = 204) => new Response(null, { status });

const call = (n = 0) => fetchMock.mock.calls[n] as [string, RequestInit];

const sent = (n = 0) => JSON.parse(call(n)[1].body as string) as unknown;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'XSRF-TOKEN=token-1; path=/';
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

describe('accountApi', () => {
  it('reads the account with its addresses, creation date and round count', async () => {
    fetchMock.mockResolvedValue(
      json({
        username: 'Ann',
        email: 'ann@example.org',
        pendingEmail: null,
        createdAt: '2026-10-12T09:00:00.123456Z',
        roundsSaved: 140,
      }),
    );
    await expect(accountApi.getAccount()).resolves.toEqual({
      username: 'Ann',
      email: 'ann@example.org',
      pendingEmail: null,
      createdAt: Date.parse('2026-10-12T09:00:00.123Z'),
      roundsSaved: 140,
    });
    expect(call()[0]).toBe('/api/account');
  });

  it.each([
    ['no username', { email: null, pendingEmail: null }],
    ['no email field', { username: 'Ann', pendingEmail: null }],
    ['an email that is not a string', { username: 'Ann', email: 3, pendingEmail: null }],
    [
      'no creation date',
      { username: 'Ann', email: null, pendingEmail: null, createdAt: 'then', roundsSaved: 1 },
    ],
    [
      'no round count',
      { username: 'Ann', email: null, pendingEmail: null, createdAt: '2026-10-12T09:00:00Z' },
    ],
  ])('rejects an account with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(accountApi.getAccount()).rejects.toMatchObject({ reachedApi: false });
  });

  it('sends a new address with the password, and removes it on its own path', async () => {
    fetchMock.mockResolvedValueOnce(noContent(202)).mockResolvedValueOnce(noContent());
    await accountApi.setEmail('ann@example.org', 'secret12');
    await accountApi.removeEmail('secret12');

    expect(call(0)[0]).toBe('/api/account/email');
    expect(call(0)[1].method).toBe('POST');
    expect(call(0)[1].headers).toMatchObject({ 'X-XSRF-TOKEN': 'token-1' });
    expect(sent(0)).toEqual({ email: 'ann@example.org', password: 'secret12' });
    expect(call(1)[0]).toBe('/api/account/email/remove');
    expect(sent(1)).toEqual({ password: 'secret12' });
  });

  it('changes the password', async () => {
    fetchMock.mockResolvedValue(noContent());
    await accountApi.changePassword('old secret', 'new secret');
    expect(call()[0]).toBe('/api/account/password');
    expect(sent()).toEqual({ currentPassword: 'old secret', newPassword: 'new secret' });
  });

  it('asks for a reset link', async () => {
    fetchMock.mockResolvedValue(noContent(202));
    await accountApi.requestPasswordReset('ann');
    expect(call()[0]).toBe('/api/auth/password-reset');
    expect(sent()).toEqual({ account: 'ann' });
  });

  it('resets the password with the token and returns the username', async () => {
    fetchMock.mockResolvedValue(json({ username: 'Ann' }));
    await expect(accountApi.resetPassword('tok', 'new secret')).resolves.toEqual({
      username: 'Ann',
    });
    expect(call()[0]).toBe('/api/auth/password-reset/confirm');
    expect(sent()).toEqual({ token: 'tok', password: 'new secret' });
  });

  it('confirms an address with the token and returns it', async () => {
    fetchMock.mockResolvedValue(json({ email: 'ann@example.org' }));
    await expect(accountApi.confirmEmail('tok')).resolves.toEqual({ email: 'ann@example.org' });
    expect(call()[0]).toBe('/api/auth/confirm-email');
    expect(sent()).toEqual({ token: 'tok' });
  });

  it('rejects a reset answer without a username as unreachable', async () => {
    fetchMock.mockResolvedValue(json({}));
    await expect(accountApi.resetPassword('tok', 'x')).rejects.toMatchObject({
      reachedApi: false,
    });
  });
});
