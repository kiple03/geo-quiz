import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { FillResultsApi } from '../data/fillResults';
import type { BoardSummary, LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import { worldGames } from '../game/games';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const entry = (overrides: Partial<LeaderboardEntry> = {}): LeaderboardEntry => ({
  rank: 1,
  username: 'Bo',
  score: 10,
  total: 10,
  durationMs: 23_415,
  savedAt: Date.parse('2026-12-03T10:00:00Z'),
  ...overrides,
});

const summaries: BoardSummary[] = [
  {
    modeId: 'capital',
    method: 'pick',
    players: 7,
    top: [
      entry({ username: 'Olle', score: 9, durationMs: 52_600 }),
      entry({ rank: 2, username: 'Bo', score: 8 }),
      entry({ rank: 3, username: 'Cy', score: 7 }),
    ],
    you: entry({ rank: 5, username: 'Ann', score: 5 }),
  },
  {
    modeId: 'map-click',
    method: 'click',
    players: 23,
    top: [entry({ username: 'ann' }), entry({ rank: 2, username: 'Bo', durationMs: 30_000 })],
    you: null,
  },
  // Another way to answer: not the board on the card.
  { modeId: 'map-click', method: 'type', players: 1, top: [entry({ username: 'Di' })], you: null },
];

const boardsWith = (list: BoardSummary[]) =>
  vi.fn<LeaderboardsApi['boards']>(() => Promise.resolve(list));

/** A game's card's rows. */
function rows(game: string) {
  return within(screen.getByRole('list', { name: `${game}: top 3` }))
    .queryAllByRole('listitem')
    .map((row) => row.textContent.replace(/\s+/g, ' ').trim());
}

/** Who is on the mountains, from the left. */
const onTop = () =>
  [...document.querySelectorAll('.mountain-range .island-mark')].map(
    (mark) => mark.parentElement?.textContent,
  );

describe('LeaderboardsScreen (ADR 0063)', () => {
  it('has a card per game in the home page’s order, with the top three and the player’s place', async () => {
    const boards = boardsWith(summaries);
    renderApp('/leaderboard', { auth: loggedIn, leaderboards: { boards } });

    expect(screen.getByRole('heading', { level: 1, name: 'Leaderboards' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Whole world' })).toBeInTheDocument();
    await screen.findByRole('list', { name: 'Capitals: top 3' });
    expect(boards).toHaveBeenCalledOnce();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      ...worldGames.map(({ id, title }) =>
        id === 'outlines' ? `${title} Name the outline` : title,
      ),
      'States and counties Find the county',
    ]);
    expect(rows('Find the country')).toEqual(['1 ann (you) 0:23.4', '2 Bo 0:30.0']);
    expect(rows('Capitals')).toEqual([
      '1 Olle 9/10 · 0:52.6',
      '2 Bo 8/10 · 0:23.4',
      '3 Cy 7/10 · 0:23.4',
      '5 Ann (you) 5/10 · 0:23.4',
    ]);
  });

  it('asks a player who is on no board of a game to play it', async () => {
    renderApp('/leaderboard', { auth: loggedIn, leaderboards: { boards: boardsWith(summaries) } });
    expect(await screen.findByRole('link', { name: 'Play Flags' })).toHaveAttribute(
      'href',
      '/games/flag-name',
    );
    expect(screen.getByRole('link', { name: 'Play Fill the map' })).toHaveAttribute(
      'href',
      '/games/fill-the-map',
    );
    expect(screen.queryByRole('link', { name: 'Play Find the country' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Play Capitals' })).not.toBeInTheDocument();
  });

  it('logged out, asks only on the boards nobody is on', async () => {
    renderApp('/leaderboard', { leaderboards: { boards: boardsWith(summaries.slice(0, 2)) } });
    expect(await screen.findByRole('link', { name: 'Play Flags' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Play Capitals' })).not.toBeInTheDocument();
  });

  it('puts who is 1st on each game’s mountain, hidden from screen readers', async () => {
    renderApp('/leaderboard', { auth: loggedIn, leaderboards: { boards: boardsWith(summaries) } });
    await screen.findByRole('list', { name: 'Capitals: top 3' });
    await vi.waitFor(() => expect(onTop()).toEqual(['ann', 'Olle']));
    expect(document.querySelector('.mountain-range')).toHaveAttribute('aria-hidden', 'true');
    // Gold only behind the player, 1st.
    expect(document.querySelectorAll('.mountain-range .ink')).toHaveLength(1);
  });

  it('opens a game’s boards from its card', async () => {
    renderApp('/leaderboard', { leaderboards: { boards: boardsWith(summaries) } });
    await screen.findByRole('list', { name: 'Capitals: top 3' });
    const hrefs = ['Find the country', 'Fill the map', 'Capitals', 'Flags'].map((game) =>
      screen.getByRole('link', { name: `${game}, all regions` }).getAttribute('href'),
    );
    expect(hrefs).toEqual([
      '/leaderboard/map-click',
      '/leaderboard/fill-the-map',
      '/leaderboard/capital',
      '/leaderboard/flag-name',
    ]);
  });

  it('shows Fill the map’s normal board, countries found as the score (ADR 0054)', async () => {
    const found = (rank: number, username: string, count: number) => ({
      ...entry({ rank, username, durationMs: 1_200_000 }),
      found: count,
      total: 197,
    });
    const board = vi.fn<FillResultsApi['board']>(() =>
      Promise.resolve({
        entries: [
          found(1, 'Bo', 197),
          found(2, 'Cy', 190),
          found(3, 'Di', 180),
          found(4, 'Eve', 170),
          found(5, 'Ann', 150),
        ],
        you: null,
        players: 5,
      }),
    );
    renderApp('/leaderboard', {
      auth: loggedIn,
      leaderboards: { boards: boardsWith([]) },
      fill: { board },
    });

    await screen.findByRole('list', { name: 'Fill the map: top 3' });
    expect(board.mock.calls).toEqual([[{ region: null, hard: false }]]);
    expect(rows('Fill the map')).toEqual([
      '1 Bo 20:00.0',
      '2 Cy 190/197 · 20:00.0',
      '3 Di 180/197 · 20:00.0',
      '5 Ann (you) 150/197 · 20:00.0',
    ]);
  });

  it('says when only Fill the map’s board could not be loaded', async () => {
    renderApp('/leaderboard', {
      leaderboards: { boards: boardsWith(summaries) },
      fill: { board: () => Promise.reject(new Error('down')) },
    });
    expect(await screen.findByText('Can’t be shown right now.')).toBeInTheDocument();
    expect(rows('Find the country')).toHaveLength(2);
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
    await screen.findByRole('list', { name: 'Capitals: top 3' });
    await act(async () => {});
    expect(boards).toHaveBeenCalledTimes(2);
  });
});
