import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { FillResultsApi } from '../data/fillResults';
import type { BoardSummary, LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const first = (overrides: Partial<LeaderboardEntry> = {}): LeaderboardEntry => ({
  rank: 1,
  username: 'Mapmaker_22',
  score: 10,
  total: 10,
  durationMs: 23_415,
  savedAt: Date.parse('2026-12-03T10:00:00Z'),
  ...overrides,
});

const summaries: BoardSummary[] = [
  {
    modeId: 'capital',
    method: 'type',
    players: 7,
    first: first({ username: 'Olle', score: 9, durationMs: 52_600 }),
    yourRank: 2,
  },
  { modeId: 'map-click', method: 'click', players: 23, first: first(), yourRank: 4 },
  {
    modeId: 'map-click',
    method: 'type',
    players: 9,
    first: first({ username: 'ann', durationMs: 41_800 }),
    yourRank: 1,
  },
];

const boardsWith = (list: BoardSummary[]) =>
  vi.fn<LeaderboardsApi['boards']>(() => Promise.resolve(list));

/** Each line of a group's table, as its cells' text. */
function lines(group: string) {
  const table = screen.getByRole('table', { name: group });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
}

describe('LeaderboardsScreen (ADR 0046)', () => {
  it("lists every game's world board like the home page, with who is 1st and the player's place", async () => {
    const boards = boardsWith(summaries);
    renderApp('/leaderboard', { auth: loggedIn, leaderboards: { boards } });

    expect(screen.getByRole('heading', { level: 1, name: 'Leaderboards' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Map modes' });
    expect(boards).toHaveBeenCalledOnce();
    expect(lines('Map modes')).toEqual([
      ['Find the country, clicking the mapclicking the map', 'Mapmaker_220:23.4', '4thof 23'],
      ['Find the country, typingtyping', 'ann0:41.8', '1stof 9'],
      // Fill the map, second as on the home page (ADR 0054): nobody on it in the fake.
      ['Fill the map, normal mapnormal map', 'nobody yet', '–'],
      ['Fill the map, hard maphard map', 'nobody yet', '–'],
    ]);
    const capitals = lines('Capitals and flags');
    expect(capitals[0]).toEqual([
      'Name the capital, picking from fourpicking from four',
      'nobody yet',
      '–',
    ]);
    // Not a full score: the score before the time.
    expect(capitals[1]).toEqual(['Name the capital, typingtyping', 'Olle9/10 · 0:52.6', '2ndof 7']);
    expect(screen.getByText('1st')).toHaveClass('leaderboards-rank--first');
  });

  it('opens a board from its line', async () => {
    renderApp('/leaderboard', { leaderboards: { boards: boardsWith(summaries) } });
    expect(await screen.findByRole('link', { name: 'Find the country, typing' })).toHaveAttribute(
      'href',
      '/leaderboard/map-click?answer=type',
    );
    expect(
      screen.getByRole('link', { name: 'Name the capital, picking from four' }),
    ).toHaveAttribute('href', '/leaderboard/capital');
  });

  it("shows Fill the map's two boards, found as the score, and opens them (ADR 0054)", async () => {
    const board: FillResultsApi['board'] = ({ region, hard }) => {
      expect(region).toBeNull();
      if (hard) {
        const entries = [{ ...first({ username: 'Cy' }), found: 188, total: 197 }];
        return Promise.resolve({ entries, you: null, players: 1 });
      }
      return Promise.resolve({
        entries: [
          { ...first({ username: 'Bo' }), found: 190, total: 197, durationMs: 1_200_000 },
          { ...first({ rank: 2, username: 'Ann' }), found: 150, total: 197 },
        ],
        you: null,
        players: 2,
      });
    };
    renderApp('/leaderboard', {
      auth: loggedIn,
      leaderboards: { boards: boardsWith([]) },
      fill: { board },
    });

    expect(await screen.findByRole('link', { name: 'Fill the map, normal map' })).toHaveAttribute(
      'href',
      '/leaderboard/fill-the-map',
    );
    expect(screen.getByRole('link', { name: 'Fill the map, hard map' })).toHaveAttribute(
      'href',
      '/leaderboard/fill-the-map?map=hard',
    );
    expect(lines('Map modes')[2]).toEqual([
      'Fill the map, normal mapnormal map',
      'Bo190/197 · 20:00.0',
      '2ndof 2',
    ]);
    expect(lines('Map modes')[3]).toEqual([
      'Fill the map, hard maphard map',
      'Cy188/197 · 0:23.4',
      '–',
    ]);
  });

  it('says when only one of the Fill the map boards could not be loaded', async () => {
    renderApp('/leaderboard', {
      leaderboards: { boards: boardsWith(summaries) },
      fill: {
        board: ({ hard }) =>
          hard
            ? Promise.reject(new Error('down'))
            : Promise.resolve({ entries: [], you: null, players: 0 }),
      },
    });
    await screen.findByRole('table', { name: 'Map modes' });
    expect(lines('Map modes').slice(2)).toEqual([
      ['Fill the map, normal mapnormal map', 'nobody yet'],
      ['Fill the map, hard maphard map', 'can’t be shown'],
    ]);
  });

  it('has no column of places when logged out', async () => {
    renderApp('/leaderboard', { leaderboards: { boards: boardsWith(summaries) } });
    await screen.findByRole('table', { name: 'Map modes' });
    expect(screen.queryByRole('columnheader', { name: 'You' })).not.toBeInTheDocument();
    expect(lines('Map modes')[0]).toHaveLength(2);
  });

  it('offers to try again when the boards could not be loaded', async () => {
    const boards = vi.fn<LeaderboardsApi['boards']>(() =>
      Promise.reject(new ApiError('Server error', { status: 500, reachedApi: true })),
    );
    const user = userEvent.setup();
    renderApp('/leaderboard', { leaderboards: { boards } });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong loading the leaderboards.',
    );
    boards.mockResolvedValue(summaries);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table', { name: 'Map modes' });
    await act(async () => {});
    expect(boards).toHaveBeenCalledTimes(2);
  });
});
