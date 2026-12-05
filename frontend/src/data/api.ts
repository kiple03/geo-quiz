/**
 * The one way the frontend calls the backend (ADR 0010, ADR 0011). Every endpoint is
 * under `/api` on the app's own origin: Vite proxies it in dev, so the browser sends the
 * session cookie like on any single site.
 */
const API_URL = '/api';

/** Where the server puts the CSRF token, and where it wants it back (ADR 0011). */
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'X-XSRF-TOKEN';

/** The endpoint that (re)sets the CSRF cookie. */
const TOKEN_PATH = '/session';

/**
 * A failed API call. `reachedApi` is false when the request never got an answer from the
 * API itself: no network, the backend down behind the dev proxy (which answers 500
 * without a problem detail), or a host with no backend at all. Show those as "can't
 * reach the server", never as a wrong answer from it.
 */
export class ApiError extends Error {
  /** The HTTP status; 0 when there was no response at all. */
  readonly status: number;
  readonly reachedApi: boolean;
  /** Invalid fields from a problem detail's `errors`, e.g. `{ username: "is taken" }`. */
  readonly fieldErrors: Readonly<Record<string, string>>;

  constructor(
    message: string,
    {
      status,
      reachedApi,
      fieldErrors = {},
    }: { status: number; reachedApi: boolean; fieldErrors?: Record<string, string> },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.reachedApi = reachedApi;
    this.fieldErrors = fieldErrors;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface ApiRequest {
  method?: Method;
  /** Sent as JSON. */
  body?: unknown;
}

/**
 * Calls the API and returns the parsed JSON body (`undefined` for 204, or a 202 with no
 * body). Sends the CSRF
 * header on every request that changes something, fetching a token first if the cookie
 * is missing. Throws `ApiError` for a network failure or any non-2xx answer.
 */
export async function apiFetch(path: string, { method = 'GET', body }: ApiRequest = {}) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers[CSRF_HEADER] = await csrfToken();

  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw unreachable(0);
  }
  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined;
  try {
    const text = await response.text();
    // 202 Accepted: done in the background, nothing to say (e.g. a reset mail, ADR 0017).
    if (response.status === 202 && text === '') return undefined;
    return JSON.parse(text) as unknown;
  } catch {
    // A 200 that isn't JSON: something other than the API answered (e.g. a static host).
    throw unreachable(response.status);
  }
}

/** The token from the cookie, or a fresh one from the server if there is none yet. */
async function csrfToken(): Promise<string> {
  const token = readCookie(CSRF_COOKIE);
  if (token !== undefined) return token;
  await apiFetch(TOKEN_PATH);
  const fresh = readCookie(CSRF_COOKIE);
  if (fresh === undefined) throw unreachable(0);
  return fresh;
}

function readCookie(name: string): string | undefined {
  for (const pair of document.cookie.split(';')) {
    const [key, ...value] = pair.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

/** The error for an answer that didn't come from the API (see `ApiError.reachedApi`). */
export const unreachable = (status: number) =>
  new ApiError("Can't reach the server right now. Try again later.", {
    status,
    reachedApi: false,
  });

/**
 * The `ApiError` for a non-2xx answer. Only a problem detail (`application/problem+json`)
 * counts as an answer from the API; anything else came from something in between.
 */
async function errorFrom(response: Response): Promise<ApiError> {
  const type = response.headers.get('Content-Type') ?? '';
  if (!type.includes('application/problem+json')) return unreachable(response.status);
  let problem: unknown;
  try {
    problem = await response.json();
  } catch {
    return unreachable(response.status);
  }
  const { detail, errors } = (problem ?? {}) as { detail?: unknown; errors?: unknown };
  return new ApiError(
    typeof detail === 'string' && detail ? detail : `Request failed (HTTP ${response.status})`,
    { status: response.status, reachedApi: true, fieldErrors: stringRecord(errors) },
  );
}

function stringRecord(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}
