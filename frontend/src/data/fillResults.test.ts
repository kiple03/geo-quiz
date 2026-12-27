import { fillResultsApi } from './fillResults';

const fetchMock = vi.fn<typeof fetch>();

const answer = (body: unknown) =>
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }),
  );
const asked = () => String(fetchMock.mock.lastCall?.[0]);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('Fill the map’s boards (ADR 0054)', () => {
  it('asks for a board by region and map, and for neither on the world’s normal one', async () => {
    const empty = { entries: [], you: null, players: 0 };
    answer(empty);
    expect(await fillResultsApi.board({ region: null, hard: false })).toEqual(empty);
    expect(asked()).toBe('/api/leaderboards/fill-the-map');
    answer(empty);
    await fillResultsApi.board({ region: 'Europe', hard: true });
    expect(asked()).toBe('/api/leaderboards/fill-the-map?region=Europe&hard=true');
  });

  it('asks for the rank on the board of the game’s settings', async () => {
    answer({ rank: 4 });
    const game = { found: 41, durationMs: 278_900.4 };
    expect(await fillResultsApi.wouldRank({ region: 'Europe', hard: true }, game)).toBe(4);
    expect(asked()).toBe(
      '/api/leaderboards/fill-the-map/place?region=Europe&hard=true&found=41&durationMs=278900',
    );
  });

  it('asks for the player’s rank on each board of a map (ADR 0063)', async () => {
    const ranks = [{ region: 'Asia', rank: 3 }];
    answer({ ranks });
    expect(await fillResultsApi.ranks(false)).toEqual(ranks);
    expect(asked()).toBe('/api/leaderboards/fill-the-map/mine');
    answer({ ranks });
    await fillResultsApi.ranks(true);
    expect(asked()).toBe('/api/leaderboards/fill-the-map/mine?hard=true');
  });
});
