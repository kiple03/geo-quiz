import { parseGlobeChanges, progressApi } from './progress';

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const none = { discovered: [], spotted: [] };

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('progressApi', () => {
  it('gives a map per kind of game, with the countries found', async () => {
    fetchMock.mockResolvedValue(
      json({ countries: { discovered: ['NOR'], spotted: ['SWE'] }, capitals: none, flags: none }),
    );
    const progress = await progressApi.mine();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/progress/mine');
    expect([...progress.countries]).toEqual([
      ['NOR', 'discovered'],
      ['SWE', 'spotted'],
    ]);
    expect(progress.flags.size).toBe(0);
  });

  it.each([
    ['a map missing', { countries: none, capitals: none }],
    [
      'ids that are not text',
      { countries: none, capitals: none, flags: { ...none, spotted: [1] } },
    ],
  ])('rejects an answer with %s as unreachable', async (_, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(progressApi.mine()).rejects.toMatchObject({ reachedApi: false });
  });
});

describe('parseGlobeChanges', () => {
  it('is null for anything but three lists of ids', () => {
    const changes = { discovered: ['NOR'], spotted: [], faded: [] };
    expect(parseGlobeChanges(changes)).toEqual(changes);
    expect(parseGlobeChanges(undefined)).toBeNull();
    expect(parseGlobeChanges({ discovered: [], spotted: [] })).toBeNull();
  });
});
