import { ApiError, apiFetch } from './api';
import { authApi } from './auth';

const fetchMock = vi.fn<typeof fetch>();

function setCookie(value: string | undefined) {
  document.cookie =
    value === undefined
      ? 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
      : `XSRF-TOKEN=${value}; path=/`;
}

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const problem = (status: number, detail: string, errors?: Record<string, string>) =>
  json({ status, detail, ...(errors && { errors }) }, status, 'application/problem+json');

/** The request the code under test made, as [url, init]. */
const call = (n = 0) => fetchMock.mock.calls[n] as [string, RequestInit];
const headersOf = (n = 0) => call(n)[1].headers as Record<string, string>;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  setCookie('token-1');
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  setCookie(undefined);
});

describe('apiFetch', () => {
  it('GETs JSON from /api on the same origin, without a CSRF header', async () => {
    fetchMock.mockResolvedValue(json({ user: null }));
    await expect(apiFetch('/session')).resolves.toEqual({ user: null });
    expect(call()[0]).toBe('/api/session');
    expect(call()[1]).toMatchObject({ method: 'GET', credentials: 'same-origin' });
    expect(headersOf()).not.toHaveProperty('X-XSRF-TOKEN');
  });

  it('sends the CSRF cookie back in a header on a POST, with a JSON body', async () => {
    fetchMock.mockResolvedValue(json({ username: 'ann' }));
    await apiFetch('/auth/login', { method: 'POST', body: { username: 'ann', password: 'pw' } });
    expect(call()[1]).toMatchObject({
      method: 'POST',
      body: '{"username":"ann","password":"pw"}',
    });
    expect(headersOf()).toMatchObject({
      'X-XSRF-TOKEN': 'token-1',
      'Content-Type': 'application/json',
    });
  });

  it('gets a CSRF token first when the cookie is missing', async () => {
    setCookie(undefined);
    fetchMock.mockImplementationOnce(async () => {
      setCookie('fresh');
      return json({ user: null });
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(apiFetch('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
    expect(call(0)[0]).toBe('/api/session');
    expect(call(1)[0]).toBe('/api/auth/logout');
    expect(headersOf(1)['X-XSRF-TOKEN']).toBe('fresh');
  });

  it('accepts a 202 with no body, but not a 200 with none', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await expect(apiFetch('/auth/password-reset', { method: 'POST' })).resolves.toBeUndefined();
    await expect(apiFetch('/session')).rejects.toMatchObject({ reachedApi: false });
  });

  it('turns a problem detail into an ApiError with its status, detail and field errors', async () => {
    fetchMock.mockResolvedValue(problem(409, 'That username is taken.', { username: 'is taken' }));
    const error = await apiFetch('/auth/register', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      reachedApi: true,
      message: 'That username is taken.',
      fieldErrors: { username: 'is taken' },
    });
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch')), 0],
    [
      'the dev proxy answers for a stopped backend',
      () => Promise.resolve(new Response('', { status: 500 })),
      500,
    ],
    [
      'a static host answers with a page',
      () =>
        Promise.resolve(
          new Response('<!doctype html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
        ),
      200,
    ],
  ])('reports the server as unreachable when %s', async (_, respond, status) => {
    fetchMock.mockImplementation(respond);
    const error = await apiFetch('/session').catch((e: unknown) => e);
    expect(error).toMatchObject({ status, reachedApi: false });
    expect((error as Error).message).toMatch(/can't reach the server/i);
  });
});

describe('authApi', () => {
  it('reads the session user, or null when nobody is logged in', async () => {
    fetchMock.mockResolvedValueOnce(json({ user: { username: 'Ann' } }));
    await expect(authApi.getSession()).resolves.toEqual({ username: 'Ann' });
    fetchMock.mockResolvedValueOnce(json({ user: null }));
    await expect(authApi.getSession()).resolves.toBeNull();
  });

  it('tells the server once that the site was opened, unless it never heard it (ADR 0070)', async () => {
    vi.resetModules();
    const { authApi: opened } = await import('./auth');
    fetchMock.mockRejectedValueOnce(new TypeError('Down'));
    await expect(opened.getSession()).rejects.toMatchObject({ reachedApi: false });
    // Slow to answer: asked again meanwhile, it is the same visit.
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((settle) => (resolve = settle)));
    const first = opened.getSession();
    fetchMock.mockImplementation(() => Promise.resolve(json({ user: null })));
    await opened.getSession();
    resolve(json({ user: null }));
    await first;
    await opened.getSession();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/session?visit=true',
      '/api/session?visit=true',
      '/api/session',
      '/api/session',
    ]);
  });

  it('rejects a session answer in the wrong shape as unreachable', async () => {
    fetchMock.mockResolvedValue(json({ something: 'else' }));
    await expect(authApi.getSession()).rejects.toMatchObject({ reachedApi: false });
  });

  it('logs in and returns the stored spelling of the username', async () => {
    fetchMock.mockResolvedValue(json({ username: 'Ann' }));
    await expect(authApi.login({ username: 'ann', password: 'secret12' })).resolves.toEqual({
      username: 'Ann',
    });
    expect(call()[0]).toBe('/api/auth/login');
  });

  it('logs out, then fetches a new CSRF token', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetchMock.mockResolvedValueOnce(json({ user: null }));
    await authApi.logout();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/logout', '/api/session']);
  });

  it('counts a logout as done even if fetching the new token fails', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(authApi.logout()).resolves.toBeUndefined();
  });

  it('deletes the account with the password, then fetches a new CSRF token', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetchMock.mockResolvedValueOnce(json({ user: null }));
    await authApi.deleteAccount('secret12');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/account/delete',
      '/api/session',
    ]);
    expect(call()[1]).toMatchObject({ method: 'POST', body: '{"password":"secret12"}' });
  });

  it('rejects a wrong password with its field error, and fetches nothing more', async () => {
    fetchMock.mockResolvedValueOnce(
      problem(400, 'Some fields are invalid.', { password: 'is wrong' }),
    );
    await expect(authApi.deleteAccount('nope')).rejects.toMatchObject({
      status: 400,
      fieldErrors: { password: 'is wrong' },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
