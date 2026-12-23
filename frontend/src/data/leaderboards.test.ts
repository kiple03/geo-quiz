import { ApiError } from './api';
import { leaderboardsApi } from './leaderboards';

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status < 400 ? 'application/json' : 'application/problem+json' },
  });

const entry = {
  rank: 1,
  username: 'Ann',
  score: 10,
  total: 10,
  durationMs: 23415,
  savedAt: '2026-12-03T10:00:06.123456Z',
};

const parsedEntry = { ...entry, savedAt: Date.parse('2026-12-03T10:00:06.123Z') };

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('leaderboardsApi.board', () => {
  it('asks for the whole world without a region, and parses the board', async () => {
    fetchMock.mockResolvedValue(
      json({
        modeId: 'map-click',
        method: 'click',
        region: null,
        entries: [entry],
        you: null,
      }),
    );

    const board = await leaderboardsApi.board('map-click', 'click', null);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/leaderboards/map-click?method=click');
    expect(board).toEqual({
      modeId: 'map-click',
      method: 'click',
      region: null,
      entries: [parsedEntry],
      you: null,
    });
  });

  it("asks for one region, and parses the player's own entry", async () => {
    const you = { ...entry, rank: 21, username: 'Bo' };
    fetchMock.mockResolvedValue(
      json({
        modeId: 'capital',
        method: 'type',
        region: 'Europe',
        entries: [entry],
        you,
      }),
    );

    const board = await leaderboardsApi.board('capital', 'type', 'Europe');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/leaderboards/capital?method=type&region=Europe');
    expect(board.method).toBe('type');
    expect(board.region).toBe('Europe');
    expect(board.you).toEqual({ ...parsedEntry, rank: 21, username: 'Bo' });
  });

  it('rejects an answer in another shape as not from the API', async () => {
    fetchMock.mockResolvedValue(json({ modeId: 'map-click', entries: [{ rank: '1' }] }));

    await expect(leaderboardsApi.board('map-click', 'click', null)).rejects.toMatchObject({
      reachedApi: false,
    });
  });

  it('rejects a board without its answer method as not from the API', async () => {
    fetchMock.mockResolvedValue(
      json({ modeId: 'map-click', region: null, entries: [], you: null }),
    );

    await expect(leaderboardsApi.board('map-click', 'click', null)).rejects.toMatchObject({
      reachedApi: false,
    });
  });

  it('passes on API errors', async () => {
    fetchMock.mockResolvedValue(
      json({ status: 400, detail: 'Some fields are invalid.', errors: { modeId: 'x' } }, 400),
    );

    const error: unknown = await leaderboardsApi
      .board('chess', 'pick', null)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, reachedApi: true });
  });
});

describe('leaderboardsApi.wouldRank (ADR 0040)', () => {
  const round = { score: 9, durationMs: 23415.6 };

  it('asks for the rank a round would have on a board', async () => {
    fetchMock.mockResolvedValue(json({ rank: 4 }));
    expect(await leaderboardsApi.wouldRank('capital', 'type', 'Europe', round)).toBe(4);
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/leaderboards/capital/place?method=type&region=Europe&score=9&durationMs=23416',
    );
  });

  it('passes on that a round has none, and refuses any other answer', async () => {
    fetchMock.mockResolvedValueOnce(json({ rank: null }));
    expect(await leaderboardsApi.wouldRank('capital', 'type', null, round)).toBeNull();
    fetchMock.mockResolvedValueOnce(json({}));
    await expect(leaderboardsApi.wouldRank('capital', 'type', null, round)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe('leaderboardsApi.boards (ADR 0056)', () => {
  const { score, ...rest } = entry;
  const { score: parsedScore, ...parsedRest } = parsedEntry;

  it('asks for the first page, and parses each board', async () => {
    const board = { modeId: 'map-click', method: 'click', region: 'Europe', players: 23 };
    const fillBoard = { region: null, hard: true, players: 1 };
    fetchMock.mockResolvedValue(
      json({
        boards: [{ ...board, top: [entry], yourRank: 4 }],
        fillBoards: [{ ...fillBoard, top: [{ ...rest, found: score }], yourRank: null }],
        lastRegion: 'Europe',
      }),
    );

    const page = await leaderboardsApi.boards();

    expect(fetchMock.mock.calls[0][0]).toBe('/api/leaderboards');
    expect(page).toEqual({
      boards: [{ ...board, top: [parsedEntry], yourRank: 4 }],
      fillBoards: [{ ...fillBoard, top: [{ ...parsedRest, found: parsedScore }], yourRank: null }],
      lastRegion: 'Europe',
    });
  });

  it.each([
    { boards: [{ modeId: 'map-click', method: 'click' }], fillBoards: [], lastRegion: null },
    { boards: [], fillBoards: [{ region: null, players: 1, top: [] }], lastRegion: null },
    { boards: [] },
  ])('rejects an answer in another shape as not from the API', async (body) => {
    fetchMock.mockResolvedValue(json(body));

    await expect(leaderboardsApi.boards()).rejects.toMatchObject({ reachedApi: false });
  });
});
