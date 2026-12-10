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
        territories: false,
        entries: [entry],
        you: null,
      }),
    );

    const board = await leaderboardsApi.board('map-click', 'click', null, false);

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/leaderboards/map-click?method=click&territories=false',
    );
    expect(board).toEqual({
      modeId: 'map-click',
      method: 'click',
      region: null,
      territories: false,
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
        territories: true,
        entries: [entry],
        you,
      }),
    );

    const board = await leaderboardsApi.board('capital', 'type', 'Europe', true);

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/leaderboards/capital?method=type&territories=true&region=Europe',
    );
    expect(board.method).toBe('type');
    expect(board.region).toBe('Europe');
    expect(board.territories).toBe(true);
    expect(board.you).toEqual({ ...parsedEntry, rank: 21, username: 'Bo' });
  });

  it('rejects an answer in another shape as not from the API', async () => {
    fetchMock.mockResolvedValue(json({ modeId: 'map-click', entries: [{ rank: '1' }] }));

    await expect(leaderboardsApi.board('map-click', 'click', null, false)).rejects.toMatchObject({
      reachedApi: false,
    });
  });

  it('rejects a board without its answer method as not from the API', async () => {
    fetchMock.mockResolvedValue(
      json({ modeId: 'map-click', region: null, entries: [], you: null }),
    );

    await expect(leaderboardsApi.board('map-click', 'click', null, false)).rejects.toMatchObject({
      reachedApi: false,
    });
  });

  it('passes on API errors', async () => {
    fetchMock.mockResolvedValue(
      json({ status: 400, detail: 'Some fields are invalid.', errors: { modeId: 'x' } }, 400),
    );

    const error: unknown = await leaderboardsApi
      .board('chess', 'pick', null, false)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, reachedApi: true });
  });
});
