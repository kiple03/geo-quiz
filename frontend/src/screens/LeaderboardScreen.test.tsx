import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, unreachable } from '../data/api';
import type { Leaderboard, LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import { logOutFromHeader } from '../test/accountMenu';
import { fixtureLoaders } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const T0 = Date.parse('2026-12-03T10:00:00Z');

const entry = (overrides: Partial<LeaderboardEntry>): LeaderboardEntry => ({
  rank: 1,
  username: 'Bo',
  score: 10,
  total: 10,
  durationMs: 23_415,
  savedAt: T0,
  ...overrides,
});

const entries = [
  entry({ username: 'Bo' }),
  entry({ username: 'ann', durationMs: 23_415 }),
  entry({ rank: 3, username: 'Cy', score: 9, durationMs: 75_000 }),
];

/** A `board` mock that answers every board with these entries. */
const boardWith = (list: LeaderboardEntry[], you: LeaderboardEntry | null = null) =>
  vi.fn<LeaderboardsApi['board']>((modeId, method, region, territories) =>
    Promise.resolve({ modeId, method, region, territories, entries: list, you }),
  );

/** A table's body rows, each as its cells' text. */
function rowTexts(table: HTMLElement) {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
}

describe('LeaderboardScreen', () => {
  it('shows the board: rank, player, score, time and date', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/map-click', { leaderboards: { board } });

    expect(screen.getByRole('heading', { level: 1, name: 'Leaderboard' })).toBeInTheDocument();
    const table = await screen.findByRole('table', {
      name: 'Find the country, clicking the map: Whole world',
    });
    expect(board).toHaveBeenCalledWith('map-click', 'click', null, false);
    expect(
      rowTexts(table).map(([rank, player, score, time]) => [rank, player, score, time]),
    ).toEqual([
      // Tenths of a second: time decides the rank.
      ['1', 'Bo', '10 / 10', '0:23.4'],
      ['1', 'ann', '10 / 10', '0:23.4'],
      ['3', 'Cy', '9 / 10', '1:15.0'],
    ]);
    const [time, date] = within(table).getAllByRole('row')[1].querySelectorAll('time');
    expect(time).toHaveAttribute('datetime', 'PT23.4S');
    expect(date).toHaveAttribute('datetime', '2026-12-03T10:00:00.000Z');
    expect(screen.getByRole('radio', { name: 'Find the country' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
  });

  it('shows the board with territories when chosen, and keeps it in the URL (ADR 0027)', async () => {
    const board = boardWith(entries);
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click?region=europe', { leaderboards: { board } });
    await screen.findByRole('table', { name: 'Find the country, clicking the map: Europe' });
    expect(screen.getByRole('radio', { name: '1 country' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: /with territories/ }));
    await screen.findByRole('table', {
      name: 'Find the country, clicking the map: Europe, with territories',
    });
    expect(board).toHaveBeenLastCalledWith('map-click', 'click', 'Europe', true);
    // Another game keeps it.
    await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
    await screen.findByRole('table', { name: 'Pick the flag: Europe, with territories' });
    expect(board).toHaveBeenLastCalledWith('flag-pick', 'pick', 'Europe', true);
  });

  it('counts the Countries chips without loading the world map', async () => {
    const world = vi.fn(fixtureLoaders.world);
    renderApp('/leaderboard/map-click?region=europe', {
      leaderboards: { board: boardWith(entries) },
      loaders: { ...fixtureLoaders, world },
    });
    await screen.findByRole('radio', { name: '1 country' });
    expect(world).not.toHaveBeenCalled();
  });

  it('shows the board of the region in the URL', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/capital?region=europe', { leaderboards: { board } });

    await screen.findByRole('table', { name: 'Name the capital, picking from four: Europe' });
    expect(board).toHaveBeenCalledWith('capital', 'pick', 'Europe', false);
    expect(screen.getByRole('radio', { name: 'Name the capital' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
  });

  it('shows the board of the answer method, and keeps it across games where it can (ADR 0022)', async () => {
    const user = userEvent.setup();
    const board = boardWith(entries);
    renderApp('/leaderboard/capital?region=europe&answer=type', { leaderboards: { board } });

    await screen.findByRole('table', { name: 'Name the capital, typing: Europe' });
    expect(board).toHaveBeenCalledWith('capital', 'type', 'Europe', false);
    expect(screen.getByRole('radio', { name: 'Typing' })).toBeChecked();

    // The region keeps the method.
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    await screen.findByRole('table', { name: 'Name the capital, typing: Whole world' });
    expect(board).toHaveBeenLastCalledWith('capital', 'type', null, false);

    // "Name the flag" can be typed too; "Pick the flag" only picked, with no method chips.
    await user.click(screen.getByRole('radio', { name: 'Name the flag' }));
    await screen.findByRole('table', { name: 'Name the flag, typing: Whole world' });
    await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
    await screen.findByRole('table', { name: 'Pick the flag: Whole world' });
    expect(board).toHaveBeenLastCalledWith('flag-pick', 'pick', null, false);
    expect(screen.queryByRole('group', { name: 'Answer by' })).not.toBeInTheDocument();

    // Back to a game with methods: its default, then the player picks typing.
    await user.click(screen.getByRole('radio', { name: 'Find the country' }));
    await screen.findByRole('table', { name: 'Find the country, clicking the map: Whole world' });
    expect(screen.getByRole('radio', { name: 'Clicking the map' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Typing' }));
    await screen.findByRole('table', { name: 'Find the country, typing: Whole world' });
    expect(board).toHaveBeenLastCalledWith('map-click', 'type', null, false);
  });

  it('loads another board when the player picks another game or region', async () => {
    const board = boardWith(entries);
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('table', { name: 'Find the country, clicking the map: Whole world' });

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    await screen.findByRole('table', { name: 'Find the country, clicking the map: Africa' });
    await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
    await screen.findByRole('table', { name: 'Pick the flag: Africa' });

    expect(board.mock.calls).toEqual([
      ['map-click', 'click', null, false],
      ['map-click', 'click', 'Africa', false],
      ['flag-pick', 'pick', 'Africa', false],
    ]);
  });

  it('keeps focus on the chosen game or region, so the arrow keys go on', async () => {
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click');
    await screen.findByText(/No ranked rounds yet/);

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    await user.keyboard('{ArrowRight}');
    await screen.findByRole('heading', { name: 'Find the country, clicking the map: Americas' });
    expect(screen.getByRole('radio', { name: 'Americas' })).toHaveFocus();

    await user.click(screen.getByRole('radio', { name: 'Name the capital' }));
    await user.keyboard('{ArrowRight}');
    await screen.findByRole('heading', { name: 'Whose capital?, picking from four: Americas' });
    expect(screen.getByRole('radio', { name: 'Whose capital?' })).toHaveFocus();
  });

  it('never shows an earlier board that answers late', async () => {
    const answers: Record<string, (board: Leaderboard) => void> = {};
    const board = vi.fn<LeaderboardsApi['board']>(
      (modeId, method, region) =>
        new Promise((resolve) => {
          answers[`${modeId}/${method}/${region}`] = resolve;
        }),
    );
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await vi.waitFor(() => expect(board).toHaveBeenCalledOnce());

    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    await vi.waitFor(() => expect(board).toHaveBeenCalledTimes(2));
    const only = (username: string) => [entry({ username })];
    await act(async () => {
      answers['map-click/click/Europe']({
        modeId: 'map-click',
        method: 'click',
        region: 'Europe',
        territories: false,
        entries: only('Eve'),
        you: null,
      });
    });
    await act(async () => {
      answers['map-click/click/null']({
        modeId: 'map-click',
        method: 'click',
        region: null,
        territories: false,
        entries: only('Wally'),
        you: null,
      });
    });

    expect(
      screen.getByRole('table', { name: 'Find the country, clicking the map: Europe' }),
    ).toHaveTextContent('Eve');
    expect(screen.queryByText('Wally')).not.toBeInTheDocument();
  });

  it('never shows the board of a player who logged out since', async () => {
    const answers: ((board: Leaderboard) => void)[] = [];
    const board = vi.fn<LeaderboardsApi['board']>(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { auth: loggedIn, leaderboards: { board } });
    await vi.waitFor(() => expect(board).toHaveBeenCalledOnce());

    await logOutFromHeader(user);
    await vi.waitFor(() => expect(board).toHaveBeenCalledTimes(2));
    const top = [entry({ username: 'Bo' })];
    await act(async () => {
      answers[1]({
        modeId: 'map-click',
        method: 'click',
        region: null,
        territories: false,
        entries: top,
        you: null,
      });
    });
    await act(async () => {
      // Ann's board, answering after she logged out.
      answers[0]({
        modeId: 'map-click',
        method: 'click',
        region: null,
        territories: false,
        entries: top,
        you: entry({ rank: 21, username: 'Ann' }),
      });
    });

    const table = screen.getByRole('table');
    expect(rowTexts(table).map(([, player]) => player)).toEqual(['Bo']);
  });

  it('draws the top three as peaks, second, first, third, hidden from screen readers', async () => {
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: {
        board: boardWith([
          entry({ username: 'Bo' }),
          entry({ rank: 2, username: 'ann', durationMs: 24_860 }),
          entry({ rank: 3, username: 'Cy', score: 9, durationMs: 21_000 }),
          entry({ rank: 4, username: 'Di', durationMs: 30_000 }),
        ]),
      },
    });

    await screen.findByRole('table');
    const peaks = document.querySelector('.board-peaks');
    expect(peaks).toHaveAttribute('aria-hidden', 'true');
    const labels = [...peaks!.querySelectorAll('.board-peak')].map((peak) => [
      peak.querySelector('.board-peak-rank')?.textContent,
      peak.querySelector('.board-peak-label')?.textContent,
    ]);
    expect(labels).toEqual([
      ['2', 'ann (you)0:24.9'],
      ['1', 'Bo0:23.4'],
      // A round that missed one says so.
      ['3', 'Cy9/10 · 0:21.0'],
    ]);
  });

  it('draws as many peaks as there are players, up to three', async () => {
    renderApp('/leaderboard/map-click', {
      leaderboards: { board: boardWith([entry({ username: 'Bo' })]) },
    });

    await screen.findByRole('table');
    expect(document.querySelectorAll('.board-peak')).toHaveLength(1);
  });

  it("marks the player's own row, ignoring case", async () => {
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries) },
    });

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows[2]).toHaveTextContent('ann (you)');
    expect(rows[1]).not.toHaveTextContent('(you)');
    // Their island marks them, hidden from screen readers ("(you)" says it).
    expect(rows[2].querySelector('.island-mark')).toHaveAttribute('aria-hidden', 'true');
    expect(rows[1].querySelector('.island-mark')).toBeNull();
  });

  it('shows under each perfect round but the first how far behind the best it is', async () => {
    renderApp('/leaderboard/map-click', {
      leaderboards: {
        board: boardWith([
          entry({ username: 'Bo' }),
          entry({ rank: 2, username: 'Di', durationMs: 24_860 }),
          entry({ rank: 3, username: 'Cy', score: 9, durationMs: 21_000 }),
        ]),
      },
    });

    const table = await screen.findByRole('table');
    expect(rowTexts(table).map(([, player, , time]) => [player, time])).toEqual([
      ['Bo', '0:23.4'],
      ['Di', '0:24.9+1.5 s'],
      // Not perfect: ranked behind every perfect round, so no gap is shown.
      ['Cy', '0:21.0'],
    ]);
  });

  it("draws the highlighter behind the player's own row only", async () => {
    const { unmount } = renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries) },
    });
    const table = await screen.findByRole('table');
    const marks = table.parentElement!.querySelectorAll('svg.highlighter');
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveAttribute('aria-hidden', 'true');
    unmount();

    renderApp('/leaderboard/map-click', { leaderboards: { board: boardWith(entries) } });
    const anonymous = await screen.findByRole('table');
    expect(anonymous.parentElement!.querySelector('svg.highlighter')).toBeNull();
  });

  it("shows the player's place below the top when they aren't in it", async () => {
    const you = entry({ rank: 21, username: 'Ann', score: 6, durationMs: 40_000 });
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries.slice(0, 1), you) },
    });

    const table = await screen.findByRole('table');
    expect(rowTexts(table).map(([rank, player]) => [rank, player])).toEqual([
      ['1', 'Bo'],
      ['21', 'Ann (you)'],
    ]);
  });

  it('loads the board again when the player logs out, without their entry', async () => {
    const you = entry({ rank: 21, username: 'Ann' });
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region, territories) =>
      Promise.resolve({ modeId, method, region, territories, entries: entries.slice(0, 1), you }),
    );
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { auth: loggedIn, leaderboards: { board } });
    expect(await screen.findByText(/\(you\)/)).toBeInTheDocument();

    board.mockImplementation((modeId, method, region, territories) =>
      Promise.resolve({
        modeId,
        method,
        region,
        territories,
        entries: entries.slice(0, 1),
        you: null,
      }),
    );
    await logOutFromHeader(user);

    // Once the new request is made the old board is gone ("Loading…"), so the table
    // found next is the new board's.
    await vi.waitFor(() => expect(board).toHaveBeenCalledTimes(2));
    const table = await screen.findByRole('table');
    expect(table).toHaveTextContent('Bo');
    expect(screen.queryByText(/\(you\)/)).not.toBeInTheDocument();
  });

  it('loads the board again for a player who logs in, for their own entry', async () => {
    const board = boardWith(entries);
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('table');
    expect(board).toHaveBeenCalledOnce();

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' }));
    await user.type(screen.getByLabelText('Username'), 'Ann');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    // Back on the board, with the player's row marked.
    const table = await screen.findByRole('table');
    expect(await within(table).findByText(/\(you\)/)).toBeInTheDocument();
    expect(board).toHaveBeenCalledTimes(2);
  });

  it('invites a logged-out player to log in or register; not a logged-in one', async () => {
    renderApp('/leaderboard/map-click');
    const main = screen.getByRole('main');
    expect(await within(main).findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(within(main).getByRole('link', { name: 'register' })).toBeInTheDocument();
  });

  it('has no login links for a logged-in player', async () => {
    renderApp('/leaderboard/map-click', { auth: loggedIn });
    await screen.findByText(/No ranked rounds yet/);
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'Log in' })).toBeNull();
  });

  it('says when nobody is on the board yet, and links to the game', async () => {
    renderApp('/leaderboard/flag-name?region=asia');

    expect(await screen.findByText(/No ranked rounds yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play Name the flag' })).toHaveAttribute(
      'href',
      '/games/flag-name?region=asia',
    );
  });

  it('shows no board for several regions, which are never ranked', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/map-click?region=europe&region=africa', { leaderboards: { board } });

    expect(await screen.findByText(/Rounds on several regions aren’t ranked/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { checked: true, name: /world|Europe|Africa/ })).toBeNull();
    await act(async () => {});
    expect(board).not.toHaveBeenCalled();
  });

  it('offers to try again when the board could not be loaded', async () => {
    const board = vi
      .fn<LeaderboardsApi['board']>()
      .mockRejectedValueOnce(unreachable(0))
      .mockRejectedValueOnce(
        new ApiError('Something went wrong on the server.', { status: 500, reachedApi: true }),
      )
      .mockRejectedValueOnce(
        new ApiError('Too many requests. Wait 30 seconds, then try again.', {
          status: 429,
          reachedApi: true,
        }),
      )
      .mockResolvedValue({
        modeId: 'map-click',
        method: 'click',
        region: null,
        territories: false,
        entries,
        you: null,
      });
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });

    expect(await screen.findByRole('alert')).toHaveTextContent(/Can’t reach the server/);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Something went wrong/);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    // A rate limit (ADR 0015): the server's answer says how long to wait.
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests. Wait 30 seconds, then try again.',
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('says so for a game that does not exist', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/chess', { leaderboards: { board } });

    expect(screen.getByText('There is no game called “chess”.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the leaderboards' })).toHaveAttribute(
      'href',
      '/leaderboard',
    );
    await act(async () => {});
    expect(board).not.toHaveBeenCalled();
  });

  it("goes from /leaderboard to the first game's board, keeping the region", async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard?region=oceania', { leaderboards: { board } });

    await screen.findByRole('table', { name: 'Find the country, clicking the map: Oceania' });
    expect(board).toHaveBeenCalledWith('map-click', 'click', 'Oceania', false);
  });
});

describe('Leaderboard link in the header', () => {
  const headerLink = () =>
    within(screen.getByRole('navigation', { name: 'Main' })).findByRole('link', {
      name: 'Leaderboard',
    });

  it("goes to the board of the game being played, on the round's region", async () => {
    renderApp('/play/capital?region=europe');
    expect(await headerLink()).toHaveAttribute('href', '/leaderboard/capital?region=europe');
  });

  it("goes to the first game's board from the menu, and the whole world's for several regions", async () => {
    renderApp('/?region=europe&region=africa');
    expect(await headerLink()).toHaveAttribute('href', '/leaderboard/map-click');
  });

  it("is hidden when the API can't be reached", async () => {
    const getSession = vi.fn(() => Promise.reject(unreachable(0)));
    renderApp('/', { auth: { getSession } });
    await vi.waitFor(() => expect(getSession).toHaveBeenCalledOnce());
    await act(async () => {});
    expect(screen.queryByRole('link', { name: 'Leaderboard' })).not.toBeInTheDocument();
    // The settings are kept in this browser: their link stays.
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });
});

describe('LeaderboardScreen’s fixed heights and slip (ADR 0040)', () => {
  it('keeps the last board, out of reach, while another one loads (ADR 0040)', async () => {
    const user = userEvent.setup();
    let answer = () => {};
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region, territories) => {
      const found = { modeId, method, region, territories, entries, you: null };
      return region === null
        ? Promise.resolve(found)
        : new Promise((resolve) => (answer = () => resolve({ ...found, entries: [entries[2]] })));
    });
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('table');

    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    expect(screen.getByText('Loading the leaderboard…')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const last = document.querySelector('.leaderboard-last');
    expect(last).toHaveAttribute('inert');
    expect(last).toHaveTextContent('Bo');

    await act(async () => answer());
    expect(rowTexts(screen.getByRole('table'))).toHaveLength(1);
    expect(document.querySelector('.leaderboard-last')).not.toBeInTheDocument();
  });

  it('does not keep the last board for another player: it may have their "(you)" row', async () => {
    const user = userEvent.setup();
    let calls = 0;
    const you = entry({ rank: 31, username: 'Ann', score: 4 });
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region, territories) =>
      ++calls === 1
        ? Promise.resolve({ modeId, method, region, territories, entries, you })
        : new Promise(() => {}),
    );
    renderApp('/leaderboard/map-click', { auth: loggedIn, leaderboards: { board } });
    await screen.findByRole('table');

    await logOutFromHeader(user);
    expect(await screen.findByText('Loading the leaderboard…')).toBeInTheDocument();
    expect(document.querySelector('.leaderboard-last')).not.toBeInTheDocument();
    expect(screen.queryByText('(you)')).not.toBeInTheDocument();
  });

  it('keeps the "Answer by" row for a game with one method', () => {
    renderApp('/leaderboard/flag-pick');
    expect(
      screen.getByText('Picking from four, the only way for this question'),
    ).toBeInTheDocument();
  });

  it('folds the choices into a slip on a phone (issue #103)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width') || query.includes('reduce'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      const user = userEvent.setup();
      renderApp('/leaderboard/map-click', { leaderboards: { board: boardWith(entries) } });
      await screen.findByRole('table');
      const slip = () => screen.getByRole('button', { name: /Find the country|Pick the flag/ });
      expect(slip()).toHaveAttribute('aria-expanded', 'false');
      expect(slip()).toHaveTextContent('Clicking the map · Whole world');
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();

      await user.click(slip());
      expect(slip()).toHaveAttribute('aria-expanded', 'true');
      // Several choices in a row: it stays open.
      await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
      await user.click(screen.getByRole('radio', { name: 'Europe' }));
      expect(slip()).toHaveTextContent('Picking from four · Europe');
      await user.click(slip());
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      expect(await screen.findByRole('table', { name: 'Pick the flag: Europe' })).toBeVisible();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
