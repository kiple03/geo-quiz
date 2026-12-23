import type { RoundResult } from '../game/engine/types';
import { ApiError } from './api';
import {
  bestFor,
  bestsPerMode,
  roundsApi,
  roundTotals,
  toSaveRequest,
  type SavedRound,
  type SettingsBest,
} from './rounds';

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const call = (n = 0) => fetchMock.mock.calls[n] as [string, RequestInit];

const T0 = Date.parse('2026-12-03T10:00:00.000Z');

const result: RoundResult = {
  config: {
    modeId: 'map-click',
    answerMethod: 'click',
    questionCount: 2,
    autoAdvanceMs: 1000,
    regions: ['Europe'],
    territories: false,
  },
  answers: [
    {
      question: { targetId: 'ALP' },
      answer: 'ALP',
      correct: true,
      askedAt: T0,
      answeredAt: T0 + 1500,
    },
    {
      question: { targetId: 'BET', options: ['BET', 'ALP'] },
      answer: 'ALP',
      correct: false,
      askedAt: T0 + 2000,
      answeredAt: T0 + 4250,
    },
  ],
  score: 1,
  total: 2,
  startedAt: T0,
  finishedAt: T0 + 5000,
  durationMs: 3750,
};

const summary = {
  id: 'round-1',
  modeId: 'map-click',
  method: 'click',
  regions: ['Europe'],
  territories: false,
  score: 1,
  total: 2,
  startedAt: '2026-12-03T10:00:00Z',
  finishedAt: '2026-12-03T10:00:05Z',
  durationMs: 3750,
  // Server times can have microseconds.
  savedAt: '2026-12-03T10:00:06.123456Z',
};

const parsedSummary: SavedRound = {
  id: 'round-1',
  modeId: 'map-click',
  method: 'click',
  regions: ['Europe'],
  territories: false,
  score: 1,
  total: 2,
  startedAt: T0,
  finishedAt: T0 + 5000,
  durationMs: 3750,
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
      method: 'click',
      regions: ['Europe'],
      territories: false,
      startedAt: '2026-12-03T10:00:00.000Z',
      finishedAt: '2026-12-03T10:00:05.000Z',
      answers: [
        {
          targetId: 'ALP',
          answer: 'ALP',
          askedAt: '2026-12-03T10:00:00.000Z',
          answeredAt: '2026-12-03T10:00:01.500Z',
        },
        {
          targetId: 'BET',
          answer: 'ALP',
          askedAt: '2026-12-03T10:00:02.000Z',
          answeredAt: '2026-12-03T10:00:04.250Z',
        },
      ],
    });
  });

  it('sends typed answers with their text, and one that named no country as null', () => {
    const typed: RoundResult = {
      ...result,
      config: { ...result.config, answerMethod: 'type' },
      answers: [
        { ...result.answers[0], typed: 'alphaland ' },
        { ...result.answers[1], answer: '', typed: 'Betalnad' },
      ],
    };
    expect(toSaveRequest('round-1', typed)).toMatchObject({
      method: 'type',
      answers: [
        { targetId: 'ALP', answer: 'ALP', typed: 'alphaland ' },
        { targetId: 'BET', answer: null, typed: 'Betalnad' },
      ],
    });
  });
});

describe('roundsApi', () => {
  it('POSTs the round with the CSRF header and returns the summary with epoch times', async () => {
    fetchMock.mockResolvedValue(json({ ...summary, place: null }, 201));
    await expect(roundsApi.save('round-1', result)).resolves.toEqual({
      round: parsedSummary,
      place: null,
      globe: null,
    });
    const [url, init] = call();
    expect(url).toBe('/api/rounds');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'X-XSRF-TOKEN': 'token-1' });
    expect(JSON.parse(init.body as string)).toEqual(toSaveRequest('round-1', result));
  });

  it('accepts the 200 of a round that was saved already, with its place on the board', async () => {
    const place = { region: 'Europe', rank: 4, players: 12, thisRound: false };
    fetchMock.mockResolvedValue(json({ ...summary, place }, 200));
    await expect(roundsApi.save('round-1', result)).resolves.toEqual({
      round: parsedSummary,
      place,
      globe: null,
    });
  });

  it('gives what the round changed on the player’s globe (ADR 0057), if it is there and right', async () => {
    const globe = { discovered: ['ALP'], spotted: [], faded: ['BET'] };
    fetchMock.mockResolvedValueOnce(json({ ...summary, place: null, globe }, 201));
    expect((await roundsApi.save('round-1', result)).globe).toEqual(globe);
    // The round is saved all the same.
    fetchMock.mockResolvedValueOnce(json({ ...summary, place: null, globe: { faded: 3 } }, 201));
    expect((await roundsApi.save('round-1', result)).globe).toBeNull();
  });

  it.each([
    ['no place', summary],
    [
      'a place without a rank',
      { ...summary, place: { region: null, players: 1, thisRound: true } },
    ],
    ['a round without its method', { ...summary, method: undefined, place: null }],
  ])('rejects a saved round with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body, 201));
    await expect(roundsApi.save('round-1', result)).rejects.toMatchObject({ reachedApi: false });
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
    await expect(roundsApi.listMine({ before: 'a b' })).resolves.toEqual({
      rounds: [],
      next: null,
    });
    expect(call()[0]).toBe('/api/rounds/mine?before=a+b');
  });

  it("asks for one game's rounds", async () => {
    fetchMock.mockResolvedValue(json({ rounds: [], next: null }));
    await roundsApi.listMine({ modeId: 'capital', before: 'round-1' });
    expect(call()[0]).toBe('/api/rounds/mine?mode=capital&before=round-1');
  });

  it.each([
    ['no rounds list', { something: 'else', next: null }],
    ['no next', { rounds: [] }],
    ['a next that is not a string', { rounds: [], next: 3 }],
    ['a round without a score', { rounds: [{ ...summary, score: undefined }], next: null }],
    ['a round with a bad time', { rounds: [{ ...summary, savedAt: 'yesterday' }], next: null }],
    ['a round with bad regions', { rounds: [{ ...summary, regions: [1] }], next: null }],
    [
      'a round without its territories setting',
      { rounds: [{ ...summary, territories: undefined }], next: null },
    ],
  ])('rejects an answer with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(roundsApi.listMine()).rejects.toMatchObject({ reachedApi: false });
  });

  it('lists my best round per mode, method and regions', async () => {
    fetchMock.mockResolvedValue(
      json({
        bests: [
          {
            modeId: 'map-click',
            method: 'click',
            regions: ['Europe'],
            territories: false,
            played: 4,
            perfect: 1,
            best: summary,
          },
        ],
      }),
    );
    await expect(roundsApi.bests()).resolves.toEqual([
      {
        modeId: 'map-click',
        method: 'click',
        regions: ['Europe'],
        territories: false,
        played: 4,
        perfect: 1,
        best: parsedSummary,
      },
    ]);
    expect(call()[0]).toBe('/api/rounds/mine/bests');
  });

  it.each([
    ['no bests list', { rounds: [] }],
    ['a best without played', { bests: [{ perfect: 0, best: summary }] }],
    ['a best without perfect', { bests: [{ played: 1, best: summary }] }],
    ['a bad best round', { bests: [{ played: 1, perfect: 0, best: { id: 1 } }] }],
  ])('rejects bests with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(roundsApi.bests()).rejects.toMatchObject({ reachedApi: false });
  });
});

/** A saved round of `modeId`, with `score` of `total` in `seconds`, saved at `savedAt`. */
function saved(
  modeId: string,
  score: number,
  total: number,
  seconds: number,
  savedAt = T0,
): SavedRound {
  const ms = seconds * 1000;
  return { ...parsedSummary, modeId, score, total, finishedAt: T0 + ms, durationMs: ms, savedAt };
}

function settingsBest(
  best: SavedRound,
  played: number,
  perfect: number,
  method: SettingsBest['method'] = 'click',
  regions: string[] = [],
  territories = false,
): SettingsBest {
  return {
    modeId: best.modeId,
    method,
    regions,
    territories,
    played,
    perfect,
    best: { ...best, method, regions, territories },
  };
}

describe('bestsPerMode', () => {
  it('sums the rounds and keeps the best by share, questions, time, then first saved', () => {
    const fast = saved('map-click', 9, 10, 30);
    const slowPerfect = saved('map-click', 10, 10, 90);
    const capital = saved('capital', 3, 10, 20);
    const tieLater = saved('capital', 3, 10, 20, T0 + 1);

    const perMode = bestsPerMode([
      settingsBest(fast, 3, 0),
      settingsBest(slowPerfect, 2, 1, 'type'),
      settingsBest(capital, 1, 0, 'pick'),
      settingsBest(tieLater, 4, 0, 'pick', ['Europe']),
    ]);

    expect(perMode).toEqual([
      { modeId: 'map-click', played: 5, best: { ...slowPerfect, method: 'type', regions: [] } },
      { modeId: 'capital', played: 5, best: { ...capital, method: 'pick', regions: [] } },
    ]);
  });
});

describe('roundTotals', () => {
  it('counts rounds and perfect rounds', () => {
    expect(
      roundTotals([
        settingsBest(saved('map-click', 10, 10, 30), 3, 2),
        settingsBest(saved('map-click', 4, 10, 30), 2, 0, 'type'),
        settingsBest(saved('capital', 10, 10, 30), 1, 1, 'pick'),
      ]),
    ).toEqual({ rounds: 6, perfect: 3 });
    expect(roundTotals([])).toEqual({ rounds: 0, perfect: 0 });
  });
});

describe('bestFor', () => {
  it('finds the best for exactly a mode, method and regions, in any order', () => {
    const world = settingsBest(saved('map-click', 8, 10, 30), 1, 0);
    const two = settingsBest(saved('map-click', 7, 10, 30), 1, 0, 'click', ['Africa', 'Europe']);
    const typed = settingsBest(saved('map-click', 6, 10, 30), 1, 0, 'type');
    const bests = [world, two, typed];

    const settings = { modeId: 'map-click', answerMethod: 'click', territories: false } as const;
    expect(bestFor(bests, { ...settings, regions: [] })).toBe(world);
    expect(bestFor(bests, { ...settings, regions: ['Europe', 'Africa'] })).toBe(two);
    expect(bestFor(bests, { ...settings, answerMethod: 'type', regions: [] })).toBe(typed);
    expect(bestFor(bests, { ...settings, regions: ['Europe'] })).toBeUndefined();
    // With territories is another game (ADR 0027).
    expect(bestFor(bests, { ...settings, regions: [], territories: true })).toBeUndefined();
    const withTerritories = settingsBest(saved('map-click', 5, 10, 30), 1, 0, 'click', [], true);
    expect(
      bestFor([...bests, withTerritories], { ...settings, regions: [], territories: true }),
    ).toBe(withTerritories);
  });
});
