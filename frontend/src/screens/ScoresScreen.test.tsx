import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { RoundsApi, RoundsPage, SavedRound, SettingsBest } from '../data/rounds';
import { logOutFromHeader } from '../test/accountMenu';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const T0 = Date.parse('2026-12-03T10:00:00Z');

const round = (overrides: Partial<SavedRound>): SavedRound => ({
  id: 'r1',
  modeId: 'map-click',
  method: 'click',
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

/** One page with these rounds, and no more. */
const onePage = (list: SavedRound[]) => (): Promise<RoundsPage> =>
  Promise.resolve({ rounds: list, next: null });

const listMineMock = () => vi.fn<RoundsApi['listMine']>();

/**
 * A table's body rows, each as its cells' text on a wide screen: without the lines that
 * only phones show (`.scores-narrow`, in place of a hidden column).
 */
function rowTexts(name = 'All rounds') {
  const table = screen.getByRole('table', { name });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => {
          const copy = cell.cloneNode(true) as HTMLElement;
          copy.querySelectorAll('.scores-narrow').forEach((narrow) => narrow.remove());
          return copy.textContent;
        }),
    );
}

describe('ScoresScreen', () => {
  it("lists the player's rounds: when, game, regions, score, and time taken", async () => {
    renderApp('/scores', { auth: loggedIn, rounds: { listMine: onePage(rounds) } });

    expect(screen.getByRole('heading', { level: 1, name: 'My scores' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'All rounds' });
    expect(
      rowTexts().map(([, game, regions, score, time]) => [game, regions, score, time]),
    ).toEqual([
      ['Find the country', 'Whole world', '7 / 10', '0:42'],
      ['Name the capital', 'Africa, Europe', '10 / 10', '3:05'],
      // A mode this version doesn't know shows its id.
      ['old-mode', 'Whole world', '7 / 10', '2:10:00'],
    ]);
    const table = screen.getByRole('table', { name: 'All rounds' });
    expect(within(table).getAllByRole('row')[1].querySelector('time')).toHaveAttribute(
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
    const listMine = listMineMock()
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }))
      .mockResolvedValueOnce({ rounds, next: null });
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Can’t reach the server right now');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table', { name: 'All rounds' });
    expect(listMine).toHaveBeenCalledTimes(2);
  });

  it('moves focus to the heading when "Try again" disappears', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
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
    const listMine = vi.fn(onePage(rounds));
    renderApp('/scores', { rounds: { listMine } });

    const main = screen.getByRole('main');
    await user.click(await within(main).findByRole('link', { name: 'Log in' }));
    expect(listMine).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('table', { name: 'All rounds' })).toBeInTheDocument();
  });

  it('hides the list after logging out', async () => {
    const user = userEvent.setup();
    renderApp('/scores', { auth: loggedIn, rounds: { listMine: onePage(rounds) } });
    await screen.findByRole('table', { name: 'All rounds' });

    await logOutFromHeader(user);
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

  it("shows each mode's best round in menu order, with how many rounds were played", async () => {
    const best = (played: number, saved: SavedRound): SettingsBest => ({
      modeId: saved.modeId,
      method: saved.method,
      regions: saved.regions,
      played,
      perfect: 0,
      best: saved,
    });
    const bests: SettingsBest[] = [
      best(1, round({ id: 'b3', modeId: 'old-mode', score: 1, total: 10 })),
      best(5, round({ id: 'b4', modeId: 'capital', method: 'type', score: 5 })),
      best(
        7,
        round({
          id: 'b2',
          modeId: 'capital',
          method: 'pick',
          regions: ['Asia'],
          score: 9,
          finishedAt: T0 + 65_000,
        }),
      ),
      best(3, round({ id: 'b1', score: 10 })),
    ];
    renderApp('/scores', {
      auth: loggedIn,
      rounds: { listMine: onePage(rounds), bests: () => Promise.resolve(bests) },
    });

    await screen.findByRole('table', { name: 'Best rounds' });
    expect(screen.getByRole('heading', { level: 2, name: 'Best rounds' })).toBeInTheDocument();
    expect(rowTexts('Best rounds')).toEqual([
      ['Find the country', 'Whole world', '10 / 10', '0:42', '3'],
      ['Name the capital', 'Asia', '9 / 10', '1:05', '12'],
      ['old-mode', 'Whole world', '1 / 10', '0:42', '1'],
    ]);
  });

  it('shows no tables before the first saved round', async () => {
    renderApp('/scores', { auth: loggedIn });
    await screen.findByText(/No saved rounds yet/);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('still shows the rounds when the bests cannot be loaded', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: {
        listMine: onePage(rounds),
        bests: () => Promise.reject(new ApiError('boom', { status: 500, reachedApi: true })),
      },
    });
    expect(
      await screen.findByText('Your best rounds can’t be shown right now.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Best rounds' })).toBeInTheDocument();
    expect(rowTexts()).toHaveLength(3);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the player as logged out when the bests get a 401', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: {
        listMine: onePage(rounds),
        bests: () =>
          Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true })),
      },
    });
    expect(await screen.findByText(/to see your saved scores/)).toBeInTheDocument();
  });

  it('shows more rounds a page at a time, and moves focus to the first new one', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 2), next: 'r2' })
      .mockResolvedValueOnce({ rounds: rounds.slice(2), next: null });
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    await screen.findByText('old-mode');
    expect(listMine).toHaveBeenLastCalledWith({ before: 'r2' });
    expect(rowTexts().map(([, game]) => game)).toEqual([
      'Find the country',
      'Name the capital',
      'old-mode',
    ]);
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    // An effect moves focus after the rows render: flush it first.
    await act(async () => {});
    const table = screen.getByRole('table', { name: 'All rounds' });
    expect(within(table).getAllByRole('row')[3]).toHaveFocus();
  });

  it('asks for the next page once while it loads', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
      .mockReturnValueOnce(new Promise(() => {}));
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    const button = screen.getByRole('button', { name: 'Loading…' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    await user.click(button);
    expect(listMine).toHaveBeenCalledTimes(2);
  });

  it('keeps the rounds shown when the next page fails, and can try again', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }))
      .mockResolvedValueOnce({ rounds: rounds.slice(1, 2), next: null });
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Can’t reach the server right now, so no more rounds can be shown.',
    );
    expect(rowTexts()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    await screen.findByText('Name the capital');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(listMine).toHaveBeenLastCalledWith({ before: 'r1' });
  });

  it('shows the player as logged out when the next page gets a 401', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
      .mockRejectedValueOnce(new ApiError('Log in first.', { status: 401, reachedApi: true }));
    renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByText(/to see your saved scores/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  describe('a "Show more" answer from before logging out and in again', () => {
    /** Logs out and back in as the same player, so the screen's request is the same. */
    async function logOutAndIn(user: ReturnType<typeof userEvent.setup>) {
      await logOutFromHeader(user);
      await user.click(
        await within(screen.getByRole('main')).findByRole('link', { name: 'Log in' }),
      );
      await user.type(screen.getByLabelText('Username'), 'Ann');
      await user.type(screen.getByLabelText('Password'), 'secret12');
      await user.click(screen.getByRole('button', { name: 'Log in' }));
    }

    it('does not log out the player again with its 401', async () => {
      const user = userEvent.setup();
      let rejectPage: (error: unknown) => void = () => {};
      const listMine = listMineMock()
        .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
        .mockReturnValueOnce(new Promise((_, reject) => (rejectPage = reject)))
        .mockResolvedValue({ rounds, next: null });
      renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

      await user.click(await screen.findByRole('button', { name: 'Show more' }));
      await logOutAndIn(user);
      await screen.findByText('old-mode');
      await act(async () => {
        rejectPage(new ApiError('Log in first.', { status: 401, reachedApi: true }));
      });

      // Still logged in.
      expect(screen.getByRole('button', { name: 'Ann, account menu' })).toBeInTheDocument();
      expect(rowTexts()).toHaveLength(3);
    });

    it('is not added to the new list', async () => {
      const user = userEvent.setup();
      let resolvePage: (page: RoundsPage) => void = () => {};
      let resolveNewList: (page: RoundsPage) => void = () => {};
      const listMine = listMineMock()
        .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
        .mockReturnValueOnce(new Promise((resolve) => (resolvePage = resolve)))
        .mockReturnValueOnce(new Promise((resolve) => (resolveNewList = resolve)));
      renderApp('/scores', { auth: loggedIn, rounds: { listMine } });

      await user.click(await screen.findByRole('button', { name: 'Show more' }));
      await logOutAndIn(user);
      await screen.findByText('Loading your scores…');
      await act(async () => resolvePage({ rounds: [round({ id: 'late' })], next: null }));
      await act(async () => resolveNewList({ rounds: rounds.slice(0, 2), next: 'r2' }));

      expect(rowTexts().map(([, game]) => game)).toEqual(['Find the country', 'Name the capital']);
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
    });
  });
});
