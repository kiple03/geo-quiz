import type { RoundResult } from '../game/engine/types';
import { ApiError } from './api';
import { roundsApi, toSaveRequest } from './rounds';

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const call = (n = 0) => fetchMock.mock.calls[n] as [string, RequestInit];

const T0 = Date.parse('2026-12-03T10:00:00.000Z');

const result: RoundResult = {
  config: { modeId: 'map-click', questionCount: 2, autoAdvanceMs: 1000, regions: ['Europe'] },
  answers: [
    { question: { targetId: 'ALP' }, answer: 'ALP', correct: true, answeredAt: T0 + 1500 },
    {
      question: { targetId: 'BET', options: ['BET', 'ALP'] },
      answer: 'ALP',
      correct: false,
      answeredAt: T0 + 4250,
    },
  ],
  score: 1,
  total: 2,
  startedAt: T0,
  finishedAt: T0 + 5000,
};

const summary = {
  id: 'round-1',
  modeId: 'map-click',
  regions: ['Europe'],
  score: 1,
  total: 2,
  startedAt: '2026-12-03T10:00:00Z',
  finishedAt: '2026-12-03T10:00:05Z',
  // Server times can have microseconds.
  savedAt: '2026-12-03T10:00:06.123456Z',
};

const parsedSummary = {
  id: 'round-1',
  modeId: 'map-click',
  regions: ['Europe'],
  score: 1,
  total: 2,
  startedAt: T0,
  finishedAt: T0 + 5000,
  savedAt: T0 + 6123,
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'XSRF-TOKEN=token-1; path=/';
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

describe('toSaveRequest', () => {
  it('sends the round id, ISO times and the answers, without score or right/wrong', () => {
    expect(toSaveRequest('round-1', result)).toEqual({
      id: 'round-1',
      modeId: 'map-click',
      regions: ['Europe'],
      startedAt: '2026-12-03T10:00:00.000Z',
      finishedAt: '2026-12-03T10:00:05.000Z',
      answers: [
        { targetId: 'ALP', answer: 'ALP', answeredAt: '2026-12-03T10:00:01.500Z' },
        { targetId: 'BET', answer: 'ALP', answeredAt: '2026-12-03T10:00:04.250Z' },
      ],
    });
  });
});

describe('roundsApi', () => {
  it('POSTs the round with the CSRF header and returns the summary with epoch times', async () => {
    fetchMock.mockResolvedValue(json(summary, 201));
    await expect(roundsApi.save('round-1', result)).resolves.toEqual(parsedSummary);
    const [url, init] = call();
    expect(url).toBe('/api/rounds');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'X-XSRF-TOKEN': 'token-1' });
    expect(JSON.parse(init.body as string)).toEqual(toSaveRequest('round-1', result));
  });

  it('accepts the 200 of a round that was saved already', async () => {
    fetchMock.mockResolvedValue(json(summary, 200));
    await expect(roundsApi.save('round-1', result)).resolves.toEqual(parsedSummary);
  });

  it('rejects with the API error when saving fails', async () => {
    fetchMock.mockResolvedValue(
      json({ status: 401, detail: 'Log in first.' }, 401, 'application/problem+json'),
    );
    const error = await roundsApi.save('round-1', result).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, reachedApi: true, message: 'Log in first.' });
  });

  it('lists the first page of my rounds', async () => {
    fetchMock.mockResolvedValue(json({ rounds: [summary], next: 'round-1' }));
    await expect(roundsApi.listMine()).resolves.toEqual({
      rounds: [parsedSummary],
      next: 'round-1',
    });
    expect(call()[0]).toBe('/api/rounds/mine');
    expect(call()[1].method).toBe('GET');
  });

  it('asks for the page after a round', async () => {
    fetchMock.mockResolvedValue(json({ rounds: [], next: null }));
    await expect(roundsApi.listMine('a b')).resolves.toEqual({ rounds: [], next: null });
    expect(call()[0]).toBe('/api/rounds/mine?before=a%20b');
  });

  it.each([
    ['no rounds list', { something: 'else', next: null }],
    ['no next', { rounds: [] }],
    ['a next that is not a string', { rounds: [], next: 3 }],
    ['a round without a score', { rounds: [{ ...summary, score: undefined }], next: null }],
    ['a round with a bad time', { rounds: [{ ...summary, savedAt: 'yesterday' }], next: null }],
    ['a round with bad regions', { rounds: [{ ...summary, regions: [1] }], next: null }],
  ])('rejects an answer with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(roundsApi.listMine()).rejects.toMatchObject({ reachedApi: false });
  });

  it('lists my best round per mode', async () => {
    fetchMock.mockResolvedValue(json({ bests: [{ modeId: 'capital', played: 4, best: summary }] }));
    await expect(roundsApi.bests()).resolves.toEqual([
      { modeId: 'capital', played: 4, best: parsedSummary },
    ]);
    expect(call()[0]).toBe('/api/rounds/mine/bests');
  });

  it.each([
    ['no bests list', { rounds: [] }],
    ['a best without played', { bests: [{ modeId: 'capital', best: summary }] }],
    ['a bad best round', { bests: [{ modeId: 'capital', played: 1, best: { id: 1 } }] }],
  ])('rejects bests with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(roundsApi.bests()).rejects.toMatchObject({ reachedApi: false });
  });
});
