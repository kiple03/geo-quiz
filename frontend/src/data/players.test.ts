import { ApiError } from './api';
import { playersApi } from './players';

const answer = {
  username: 'Ida',
  since: '2026-12-11',
  rounds: 3,
  perfectRounds: 1,
  globe: {
    countries: { discovered: ['FRA'], spotted: ['DEU'] },
    capitals: { discovered: [], spotted: [] },
    flags: { discovered: [], spotted: [] },
  },
  places: [{ modeId: 'map-click', method: 'click', region: null, rank: 1, players: 2 }],
  fillPlaces: [{ region: 'Europe', hard: true, rank: 1, players: 1 }],
  ahead: { countries: 1, capitals: 0, flags: 0 },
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

describe('playersApi', () => {
  it('reads a player, with the day they registered as that day here', async () => {
    const fetchMock = answerWith(answer);
    const player = await playersApi.player('Ida');
    expect(fetchMock).toHaveBeenCalledWith('/api/players/Ida', expect.anything());
    expect(new Date(player.since).getDate()).toBe(11);
    expect(player.globe.countries.get('DEU')).toBe('spotted');
    expect(player.places).toEqual(answer.places);
    expect(player.fillPlaces).toEqual(answer.fillPlaces);
    expect(player.ahead).toEqual(answer.ahead);
  });

  it('has no counts for a logged-out visitor', async () => {
    answerWith({ ...answer, ahead: null });
    expect((await playersApi.player('Ida')).ahead).toBeNull();
  });

  it.each([
    ['no day', { ...answer, since: null }],
    ['no globe', { ...answer, globe: undefined }],
    ['a place without a rank', { ...answer, places: [{ ...answer.places[0], rank: null }] }],
    ['half the counts', { ...answer, ahead: { countries: 1 } }],
    ['no object', []],
  ])('refuses an answer with %s', async (_, body) => {
    answerWith(body);
    await expect(playersApi.player('Ida')).rejects.toBeInstanceOf(ApiError);
  });
});
