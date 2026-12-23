import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { Boards, LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const entry = (
  rank: number,
  username: string,
  overrides: Partial<LeaderboardEntry> = {},
): LeaderboardEntry => ({
  rank,
  username,
  score: 10,
  total: 10,
  durationMs: 23_415,
  savedAt: Date.parse('2026-12-03T10:00:00Z'),
  ...overrides,
});

const fillEntry = (rank: number, username: string, found: number, total: number) => ({
  rank,
  username,
  found,
  total,
  durationMs: 23_415,
  savedAt: Date.parse('2026-12-03T10:00:00Z'),
});

const page: Boards = {
  boards: [
    {
      modeId: 'capital',
      method: 'type',
      region: null,
      players: 7,
      top: [entry(1, 'Olle', { score: 9, durationMs: 52_600 })],
      yourRank: 4,
    },
    {
      modeId: 'map-click',
      method: 'click',
      region: 'Europe',
      players: 5,
      // Ann's name as registered, whatever its case; Ida and Bo are tied.
      top: [entry(1, 'ann'), entry(2, 'Ida'), entry(2, 'Bo')],
      yourRank: 1,
    },
  ],
  fillBoards: [
    {
      region: 'Europe',
      hard: true,
      players: 1,
      top: [fillEntry(1, 'Ann', 40, 46)],
      yourRank: 1,
    },
    {
      region: 'Asia',
      hard: false,
      players: 2,
      top: [fillEntry(1, 'Bo', 47, 47), fillEntry(2, 'Ann', 30, 47)],
      yourRank: 2,
    },
  ],
  lastRegion: 'Europe',
};

const boardsOf = (boards: Boards) =>
  vi.fn<LeaderboardsApi['boards']>(() => Promise.resolve(boards));

/** The lines of a region's table: the cells' text, as a screen reader gets them. */
function lines(region: string) {
  return within(screen.getByRole('table', { name: region }))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
}

const picked = () => screen.getByRole('radio', { checked: true });

describe('LeaderboardsScreen (ADR 0056)', () => {
  it("lists every game of the region with its top three and the player's place", async () => {
    const boards = boardsOf(page);
    renderApp('/leaderboard?region=europe', { auth: loggedIn, leaderboards: { boards } });

    await screen.findByRole('table', { name: 'Europe' });
    expect(boards).toHaveBeenCalledOnce();
    expect(document.title).toBe('Leaderboards · Europe — Paper Globe');
    const europe = lines('Europe');
    expect(europe.slice(0, 4)).toEqual([
      [
        'Find the country, clicking the mapclicking the map',
        'ann0:23.4',
        'Ida0:23.4',
        'Bo2nd · 0:23.4',
        '1stof 5',
      ],
      ['Find the country, typingtyping', 'nobody yet', '', '', '–'],
      ['Fill the map, normal mapnormal map', 'nobody yet', '', '', '–'],
      ['Fill the map, hard maphard map', 'Ann40/46 · 0:23.4', '', '', '1stof 1'],
    ]);
    // Every game has its line, and the player's own name is marked.
    expect(europe).toHaveLength(11);
    expect(screen.getByText('ann').parentElement).toHaveClass('leaderboards-name--you');
    expect(screen.getByText('Ida').parentElement).not.toHaveClass('leaderboards-name--you');
  });

  it("changes the region, and counts the player's 1st places on each", async () => {
    const user = userEvent.setup();
    const boards = boardsOf(page);
    renderApp('/leaderboard?region=europe', { auth: loggedIn, leaderboards: { boards } });

    expect(await screen.findByRole('radio', { name: 'Europe' })).toHaveAccessibleDescription(
      '1st on 2 boards',
    );
    expect(screen.getByRole('radio', { name: 'Asia' })).not.toHaveAccessibleDescription();
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));

    expect(lines('Whole world')[4]).toEqual([
      'Name the capital, picking from fourpicking from four',
      'nobody yet',
      '',
      '',
      '–',
    ]);
    expect(lines('Whole world')[5][1]).toBe('Olle9/10 · 0:52.6');
    expect(boards).toHaveBeenCalledOnce();
  });

  it('opens on the region the player last played, unless the URL has one', async () => {
    renderApp('/leaderboard', { auth: loggedIn, leaderboards: { boards: boardsOf(page) } });
    await screen.findByRole('table', { name: 'Europe' });
    expect(picked()).toHaveAccessibleName('Europe');
  });

  it('opens on the whole world when the URL says so, or before a first game', async () => {
    const view = renderApp('/leaderboard?region=world', {
      auth: loggedIn,
      leaderboards: { boards: boardsOf(page) },
    });
    await screen.findByRole('table', { name: 'Whole world' });
    view.unmount();

    renderApp('/leaderboard', {
      auth: loggedIn,
      leaderboards: { boards: boardsOf({ ...page, lastRegion: null }) },
    });
    await screen.findByRole('table', { name: 'Whole world' });
  });

  it('opens on the region this tab last had when logged out, without places', async () => {
    const user = userEvent.setup();
    renderApp('/games/map-click?region=asia', { leaderboards: { boards: boardsOf(page) } });
    await user.click(await screen.findByRole('link', { name: 'Leaderboard' }));

    await screen.findByRole('table', { name: 'Asia' });
    expect(screen.queryByRole('columnheader', { name: 'You' })).not.toBeInTheDocument();
    expect(screen.queryByText(/A flag counts/)).not.toBeInTheDocument();
  });

  it("opens the region's board from a line", async () => {
    renderApp('/leaderboard?region=europe', { leaderboards: { boards: boardsOf(page) } });
    expect(await screen.findByRole('link', { name: 'Find the country, typing' })).toHaveAttribute(
      'href',
      '/leaderboard/map-click?region=europe&answer=type',
    );
    expect(screen.getByRole('link', { name: 'Fill the map, hard map' })).toHaveAttribute(
      'href',
      '/leaderboard/fill-the-map?region=europe&map=hard',
    );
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
    boards.mockResolvedValue(page);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table');
    await act(async () => {});
    expect(boards).toHaveBeenCalledTimes(2);
  });
});
