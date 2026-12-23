import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import type { PlayerPage, PlayerPlace } from '../data/players';
import { renderApp } from '../test/renderApp';

const asAnn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const place = (rank: number, over: Partial<PlayerPlace> = {}): PlayerPlace => ({
  modeId: 'map-click',
  method: 'click',
  region: null,
  rank,
  players: 20,
  ...over,
});

const ida: PlayerPage = {
  username: 'Ida',
  since: new Date(2026, 11, 11).getTime(),
  rounds: 212,
  perfectRounds: 47,
  globe: {
    countries: new Map([['AAA', 'discovered']]),
    capitals: new Map(),
    flags: new Map([['BBB', 'discovered']]),
  },
  places: [
    place(4, { region: 'Europe', method: 'type' }),
    place(1, { region: 'Oceania', players: 21 }),
  ],
  fillPlaces: [{ region: 'Asia', hard: true, rank: 2, players: 9 }],
  ahead: null,
};
const playersWith = (over: Partial<PlayerPage> = {}) => ({
  player: vi.fn(() => Promise.resolve({ ...ida, ...over })),
});

const places = () =>
  within(screen.getByRole('region', { name: 'Best places' })).getAllByRole('listitem');

describe('A player’s page (/players/:username, ADR 0060)', () => {
  it('says who they are, and shows their globe', async () => {
    renderApp('/players/ida', { players: playersWith() });
    // As registered, whatever the address says.
    expect(await screen.findByRole('heading', { level: 1, name: 'Ida' })).toBeInTheDocument();
    expect(screen.getByText(/^On the map since .*2026/)).toHaveTextContent('11');
    expect(document.querySelector('main')).toHaveTextContent('rounds played212');
    expect(document.querySelector('main')).toHaveTextContent('perfect rounds47');
    expect(await screen.findByRole('radio', { name: /^Countries\s*1\s*of 2/ })).toBeChecked();
    expect(screen.getByRole('button', { name: /^Europe/ })).toHaveAccessibleName(/finished/);
    expect(document.title).toBe('Ida — Paper Globe');
    expect(screen.queryByRole('navigation', { name: 'Your discoveries' })).not.toBeInTheDocument();
  });

  it('lists the best places, each leading to its board', async () => {
    renderApp('/players/Ida', { players: playersWith() });
    await screen.findByRole('region', { name: 'Best places' });
    expect(places().map((line) => line.textContent)).toEqual([
      '1stFind the country Oceaniaof 21',
      '2ndFill the map Asia, hardof 9',
      '4thFind the country Europe, typingof 20',
    ]);
    expect(places().map((line) => within(line).getByRole('link').getAttribute('href'))).toEqual([
      '/leaderboard/map-click?region=oceania',
      '/leaderboard/fill-the-map?region=asia&map=hard',
      '/leaderboard/map-click?region=europe&answer=type',
    ]);
  });

  it('shows five places, then the rest, with the focus on the first of them', async () => {
    const user = userEvent.setup();
    const regions = [null, 'Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
    const seven = [
      ...regions.map((region, i) => place(i + 1, { region })),
      place(7, { modeId: 'capital', method: 'pick' }),
    ];
    renderApp('/players/Ida', { players: playersWith({ places: seven, fillPlaces: [] }) });
    const more = await screen.findByRole('button', { name: '2 more places' });
    expect(places()).toHaveLength(5);
    await user.click(more);
    expect(places()).toHaveLength(7);
    expect(within(places()[5]).getByRole('link')).toHaveFocus();
    expect(more).not.toBeInTheDocument();
  });

  it('shows a sixth place instead of a button for it, and no section without places', async () => {
    const regions = [null, 'Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
    const six = regions.map((region, i) => place(i + 1, { region }));
    const { unmount } = renderApp('/players/Ida', {
      players: playersWith({ places: six, fillPlaces: [] }),
    });
    await screen.findByRole('region', { name: 'Best places' });
    expect(places()).toHaveLength(6);
    unmount();
    renderApp('/players/Ida', { players: playersWith({ places: [], fillPlaces: [] }) });
    await screen.findByRole('radio', { name: /^Countries/ });
    expect(screen.queryByText('Best places')).not.toBeInTheDocument();
  });

  it('tells a logged-in player how far ahead they are, on the chosen globe', async () => {
    const user = userEvent.setup();
    const ahead = { countries: 27, capitals: 0, flags: 1 };
    renderApp('/players/Ida', { auth: asAnn, players: playersWith({ ahead }) });
    await screen.findByRole('radio', { name: /^Countries/ });
    const line = () => document.querySelector('.player-ahead');
    expect(line()).toHaveTextContent('Ida has discovered 27 countries you haven’t.');
    await user.click(screen.getByRole('radio', { name: /^Flags/ }));
    expect(line()).toHaveTextContent('Ida has discovered 1 flag you haven’t.');
    await user.click(screen.getByRole('radio', { name: /^Capitals/ }));
    expect(line()).toBeEmptyDOMElement();
  });

  it('leaves the line out when they are nowhere ahead', async () => {
    const ahead = { countries: 0, capitals: 0, flags: 0 };
    renderApp('/players/Ida', { auth: asAnn, players: playersWith({ ahead }) });
    await screen.findByRole('radio', { name: /^Countries/ });
    expect(document.querySelector('.player-ahead')).not.toBeInTheDocument();
  });

  it('leads to Discoveries for the player’s own name, whatever its case', async () => {
    const players = playersWith();
    renderApp('/players/ANN', { auth: asAnn, players });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Discoveries' }),
    ).toBeInTheDocument();
    expect(players.player).not.toHaveBeenCalled();
  });

  it('is off the map for a player who isn’t there, or a name nobody can have', async () => {
    // By default there is no player.
    const { unmount } = renderApp('/players/Nobody');
    expect(await screen.findByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
    expect(screen.getByText(/There is no player called/)).toHaveTextContent('Nobody');
    unmount();
    const players = playersWith();
    renderApp('/players/no%20one', { players });
    expect(await screen.findByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
    expect(players.player).not.toHaveBeenCalled();
  });

  it('asks again after an error, with the focus on the name', async () => {
    const user = userEvent.setup();
    const { player } = playersWith();
    player.mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }));
    renderApp('/players/Ida', { players: { player } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Can’t reach the server right now');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Ida' })).toHaveFocus();
    expect(await screen.findByRole('radio', { name: /^Countries/ })).toBeInTheDocument();
  });

  it('shows discovered countries in the key in every region’s colour', async () => {
    renderApp('/players/Ida', { players: playersWith() });
    const key = await screen.findByRole('list', { name: 'Key' });
    const discovered = within(key).getAllByRole('listitem')[0];
    expect(discovered).toHaveTextContent('Discovered');
    expect(discovered.querySelectorAll('polygon')).toHaveLength(5);
  });

  it('is opened from a leaderboard, and leads back to that board', async () => {
    const user = userEvent.setup();
    const entry = (rank: number, username: string): LeaderboardEntry => ({
      rank,
      username,
      score: 10,
      total: 10,
      durationMs: 15_000 + rank * 1000,
      savedAt: 0,
    });
    const board: LeaderboardsApi['board'] = (modeId, method, region) =>
      Promise.resolve({
        modeId,
        method,
        region,
        entries: [entry(1, 'Ida'), entry(2, 'Ann')],
        you: null,
      });
    renderApp('/leaderboard/map-click?region=europe', {
      auth: asAnn,
      leaderboards: { board },
      players: playersWith(),
    });
    expect(await screen.findByRole('link', { name: 'Ann' })).toHaveAttribute('href', '/me');
    // The island is part of the link.
    const link = screen.getByRole('link', { name: 'Ida' });
    await user.click(link.querySelector('.island-mark')!);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ida' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Back to the leaderboard$/ }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked());

    // And from the page to a board: back to the player.
    await user.click(await screen.findByRole('link', { name: 'Ida' }));
    await screen.findByRole('region', { name: 'Best places' });
    await user.click(within(places()[0]).getByRole('link'));
    expect(await screen.findByRole('link', { name: /Back to Ida$/ })).toBeInTheDocument();
  });
});
