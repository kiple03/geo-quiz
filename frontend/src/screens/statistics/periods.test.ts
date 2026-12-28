import type { Statistics } from '../../data/statistics';
import { games as allGames } from '../../game/games';
import { gameModes } from '../../game/modes/registry';
import { bandHeight, curveOf, FIGURES, formatCount, formatDay, gamesOf, totalOf } from './periods';

const TODAY = Date.UTC(2027, 0, 28) / 86_400_000;
const [VISITS, GAMES, PLAYERS, VOYAGE] = FIGURES;

const statistics = (changes: Partial<Statistics> = {}): Statistics => ({
  today: TODAY,
  since: TODAY - 400,
  visitsSince: TODAY - 400,
  players: 3,
  activePlayers: 1,
  counts: [],
  ...changes,
});

describe('totalOf', () => {
  it('adds up what belongs to each figure, in the period only', () => {
    const some = statistics({
      counts: [
        { day: TODAY - 7, what: 'visit', count: 100 },
        { day: TODAY - 6, what: 'visit', count: 2 },
        { day: TODAY, what: 'visit', count: 3 },
        { day: TODAY, what: 'new-player', count: 4 },
        { day: TODAY, what: 'logged-in:map-click', count: 10 },
        { day: TODAY, what: 'logged-in:daily-voyage', count: 20 },
        { day: TODAY, what: 'logged-out:daily-voyage', count: 30 },
      ],
    });
    expect([VISITS, GAMES, PLAYERS, VOYAGE].map((f) => totalOf(some, f, 7))).toEqual([
      5, 60, 4, 50,
    ]);
    expect(totalOf(some, VISITS, 28)).toBe(105);
  });
});

describe('curveOf', () => {
  it('has a point per day, 0 where nothing happened', () => {
    const some = statistics({ counts: [{ day: TODAY - 1, what: 'visit', count: 3 }] });
    const { weekly, points } = curveOf(some, VISITS, 7);
    expect(weekly).toBe(false);
    expect(points.map(({ count }) => count)).toEqual([0, 0, 0, 0, 0, 3, 0]);
    expect(points[6].day).toBe(TODAY);
  });

  it('begins at the first day that is known, visits later than the rest', () => {
    const young = statistics({ since: TODAY - 10, visitsSince: TODAY - 2 });
    expect(curveOf(young, VISITS, 28).points).toHaveLength(3);
    expect(curveOf(young, PLAYERS, 28).points).toHaveLength(11);
    expect(curveOf(statistics({ visitsSince: null }), VISITS, 28).points).toEqual([]);
  });

  it('has a point per week for a year, of whole weeks that end today', () => {
    const year = statistics({
      counts: [
        { day: TODAY, what: 'visit', count: 1 },
        { day: TODAY - 6, what: 'visit', count: 2 },
        { day: TODAY - 7, what: 'visit', count: 4 },
      ],
    });
    const { weekly, points } = curveOf(year, VISITS, 364);
    expect(weekly).toBe(true);
    expect(points).toHaveLength(52);
    expect(points.slice(-2)).toEqual([
      { day: TODAY - 13, count: 4 },
      { day: TODAY - 6, count: 3 },
    ]);
    // 100 days are 14 weeks and 2 days, which are left out.
    const young = curveOf(statistics({ visitsSince: TODAY - 99 }), VISITS, 364).points;
    expect(young).toHaveLength(14);
    expect(young[0].day).toBe(TODAY - 97);
  });
});

describe('bandHeight', () => {
  it.each([
    [0, 1],
    [4, 1],
    [5, 2],
    [164, 50],
    [200, 50],
    [201, 100],
    [1043, 500],
  ])('colours %i in steps of %i', (highest, step) => expect(bandHeight(highest)).toBe(step));
});

describe('gamesOf', () => {
  it('puts both directions of a question together, the most played first', () => {
    const games = gamesOf(
      statistics({
        counts: [
          { day: TODAY, what: 'logged-in:flag-name', count: 2 },
          { day: TODAY, what: 'logged-out:flag-pick', count: 3 },
          { day: TODAY, what: 'logged-in:fill-the-map', count: 1 },
          { day: TODAY - 7, what: 'logged-in:capital', count: 50 },
        ],
      }),
      7,
    );
    expect(games.slice(0, 2)).toEqual([
      { title: 'Flags', loggedIn: 2, loggedOut: 3 },
      { title: 'Fill the map', loggedIn: 1, loggedOut: 0 },
    ]);
    // The voyage too.
    expect(games).toHaveLength(allGames.length + 1);
  });

  it('has every game mode', () => {
    const counts = gameModes.map(({ id }) => ({ day: TODAY, what: `logged-in:${id}`, count: 1 }));
    const total = gamesOf(statistics({ counts }), 7).reduce((sum, g) => sum + g.loggedIn, 0);
    expect(total).toBe(gameModes.length);
  });
});

it('writes days and large numbers', () => {
  expect(formatDay(TODAY)).toBe('28 Jan');
  expect([7, 988, 2988, 1234567].map(formatCount)).toEqual([
    '7',
    '988',
    '2\u00a0988',
    '1\u00a0234\u00a0567',
  ]);
});
