import { statisticsApi } from './statistics';

const answer = {
  today: '2027-01-10',
  since: '2026-12-24',
  visitsSince: null,
  players: 312,
  activePlayers: 47,
  counts: [{ day: '2027-01-09', what: 'visit', count: 5 }],
};

function answerWith(body: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('statisticsApi', () => {
  it('reads the days as numbers to count with', async () => {
    const fetchMock = answerWith(answer);
    const statistics = await statisticsApi.read();
    expect(fetchMock).toHaveBeenCalledWith('/api/statistics', expect.anything());
    expect(statistics.today - statistics.since!).toBe(17);
    expect(statistics.visitsSince).toBeNull();
    expect(statistics.counts).toEqual([{ day: statistics.today - 1, what: 'visit', count: 5 }]);
    expect(statistics.players).toBe(312);
  });

  it.each([null, {}, { ...answer, today: 'soon' }, { ...answer, counts: [{ day: '2027-01-09' }] }])(
    'refuses an answer that is not the API’s: %j',
    async (body) => {
      answerWith(body);
      await expect(statisticsApi.read()).rejects.toMatchObject({ reachedApi: false });
    },
  );
});
