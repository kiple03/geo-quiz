import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { SavedRound } from '../data/rounds';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const T0 = Date.parse('2026-12-03T10:00:00Z');

const round = (overrides: Partial<SavedRound>): SavedRound => ({
  id: 'r1',
  modeId: 'map-click',
  regions: [],
  score: 7,
  total: 10,
  startedAt: T0,
  finishedAt: T0 + 42_000,
  savedAt: T0 + 43_000,
  ...overrides,
});

const rounds: SavedRound[] = [
  round({ id: 'r1' }),
  round({
    id: 'r2',
    modeId: 'capital',
    regions: ['Africa', 'Europe'],
    score: 10,
    finishedAt: T0 + 185_000,
  }),
  round({ id: 'r3', modeId: 'old-mode', finishedAt: T0 + 7_800_000 }),
];

/** The table's body rows, each as its cells' text. */
function rowTexts() {
  const table = screen.getByRole('table', { name: 'My scores' });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
}

describe('ScoresScreen', () => {
  it("lists the player's rounds: game, regions, score, when, and time taken", async () => {
    renderApp('/scores', { auth: loggedIn, rounds: { listMine: () => Promise.resolve(rounds) } });

    expect(screen.getByRole('heading', { level: 1, name: 'My scores' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'My scores' });
    expect(
      rowTexts().map(([game, regions, score, , time]) => [game, regions, score, time]),
    ).toEqual([
      ['Find the country', 'Whole world', '7 / 10', '42 s'],
      ['Name the capital', 'Africa, Europe', '10 / 10', '3 min 05 s'],
      // A mode this version doesn't know shows its id.
      ['old-mode', 'Whole world', '7 / 10', '2 h 10 min'],
    ]);
    expect(screen.getAllByRole('row')[1].querySelector('time')).toHaveAttribute(
      'datetime',
      '2026-12-03T10:00:43.000Z',
    );
  });

  it('says when there are no saved rounds yet', async () => {
    renderApp('/scores', { auth: loggedIn });
    expect(await screen.findByText(/No saved rounds yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'menu' })).toHaveAttribute('href', '/');
  });

  it('can try again when the server could not be reached', async () => {
    const user = userEvent.setup();
    const listMine = vi
      .fn<() => Promise<SavedRound[]>>()
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }))
      .mockResolvedValueOnce(rounds);
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Can’t reach the server right now');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table', { name: 'My scores' });
    expect(listMine).toHaveBeenCalledTimes(2);
  });

  it('moves focus to the heading when "Try again" disappears', async () => {
    const user = userEvent.setup();
    const listMine = vi
      .fn<() => Promise<SavedRound[]>>()
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }))
      .mockReturnValueOnce(new Promise(() => {}));
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading your scores…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'My scores' })).toHaveFocus();
  });

  it('shows the player as logged out when the session ended on the server (401)', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: {
        listMine: () =>
          Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true })),
      },
    });
    expect(await screen.findByText(/to see your saved scores/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Account' });
    expect(within(nav).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('words an error from the API itself differently', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: {
        listMine: () => Promise.reject(new ApiError('boom', { status: 500, reachedApi: true })),
      },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong loading your scores.',
    );
  });

  it('offers a logged-out player to log in, then comes back to the scores', async () => {
    const user = userEvent.setup();
    const listMine = vi.fn(() => Promise.resolve(rounds));
    renderApp('/scores', { rounds: { listMine } });

    const main = screen.getByRole('main');
    await user.click(await within(main).findByRole('link', { name: 'Log in' }));
    expect(listMine).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('table', { name: 'My scores' })).toBeInTheDocument();
  });

  it('hides the list after logging out', async () => {
    const user = userEvent.setup();
    renderApp('/scores', { auth: loggedIn, rounds: { listMine: () => Promise.resolve(rounds) } });
    await screen.findByRole('table', { name: 'My scores' });

    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText(/to see your saved scores/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says so when the API cannot be reached at startup', async () => {
    renderApp('/scores', {
      auth: {
        getSession: () => Promise.reject(new ApiError('down', { status: 0, reachedApi: false })),
      },
    });
    expect(await screen.findByText(/your scores can’t be shown/)).toBeInTheDocument();
  });
});
