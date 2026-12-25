import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, unreachable } from '../data/api';
import type { Leaderboard, LeaderboardEntry, LeaderboardsApi } from '../data/leaderboards';
import { logOutFromHeader } from '../test/accountMenu';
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
  vi.fn<LeaderboardsApi['board']>((modeId, method, region) =>
    Promise.resolve({ modeId, method, region, entries: list, you }),
  );

/** The board's rows: rank, player ("(you)" after the player's own) and result. */
function rowTexts(list: HTMLElement) {
  return within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent.replace(/\s+/g, ' ').trim());
}

describe('LeaderboardScreen', () => {
  it('shows the board: rank, player, time, and the score when it isn’t full', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/map-click', { leaderboards: { board } });

    expect(screen.getByRole('heading', { level: 1, name: 'Find the country' })).toBeInTheDocument();
    const list = await screen.findByRole('list', {
      name: 'Find the country, clicking the map: Whole world',
    });
    expect(board).toHaveBeenCalledWith('map-click', 'click', null);
    // Tenths of a second: time decides the rank.
    expect(rowTexts(list)).toEqual(['1 Bo 0:23.4', '1 ann 0:23.4', '3 Cy 9/10 · 1:15.0']);
    expect(list.querySelector('time')).toHaveAttribute('datetime', 'PT23.4S');
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
  });

  it('opens an old link with territories on the board without (ADR 0046)', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/map-click?region=europe&territories=on', { leaderboards: { board } });

    await screen.findByRole('list', { name: 'Find the country, clicking the map: Europe' });
    expect(board).toHaveBeenCalledWith('map-click', 'click', 'Europe');
    expect(screen.queryByRole('group', { name: 'Countries' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Game' })).not.toBeInTheDocument();
  });

  it('leads back to all the leaderboards, focusing the card of this game', async () => {
    const user = userEvent.setup();
    renderApp('/leaderboard/capital?answer=type', { leaderboards: { board: boardWith(entries) } });

    await user.click(screen.getByRole('link', { name: 'All leaderboards' }));

    expect(await screen.findByRole('link', { name: 'Capitals, all regions' })).toHaveFocus();
  });

  it('shows the board of the region in the URL', async () => {
    const board = boardWith(entries);
    renderApp('/leaderboard/capital?region=europe', { leaderboards: { board } });

    await screen.findByRole('list', { name: 'Name the capital, picking from four: Europe' });
    expect(board).toHaveBeenCalledWith('capital', 'pick', 'Europe');
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
  });

  it('shows the board of the answer method, and keeps it across games where it can (ADR 0022)', async () => {
    const user = userEvent.setup();
    const board = boardWith(entries);
    renderApp('/leaderboard/capital?region=europe&answer=type', { leaderboards: { board } });

    await screen.findByRole('list', { name: 'Name the capital, typing: Europe' });
    expect(board).toHaveBeenCalledWith('capital', 'type', 'Europe');
    expect(screen.getByRole('radio', { name: 'Typing' })).toBeChecked();

    // The region keeps the method.
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    await screen.findByRole('list', { name: 'Name the capital, typing: Whole world' });
    expect(board).toHaveBeenLastCalledWith('capital', 'type', null);

    // Picking: the method keeps the region.
    await user.click(screen.getByRole('radio', { name: 'Picking' }));
    await screen.findByRole('list', { name: 'Name the capital, picking from four: Whole world' });
    expect(board).toHaveBeenLastCalledWith('capital', 'pick', null);
  });

  it('switches the question, with the region, and the method where it is offered', async () => {
    const user = userEvent.setup();
    const board = boardWith(entries);
    renderApp('/leaderboard/flag-name?region=europe&answer=type', { leaderboards: { board } });
    await screen.findByRole('list', { name: 'Name the flag, typing: Europe' });

    await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
    // Only answered by picking: no choice of a method.
    await screen.findByRole('list', { name: 'Pick the flag: Europe' });
    expect(board).toHaveBeenLastCalledWith('flag-pick', 'pick', 'Europe');
    expect(screen.queryByRole('radio', { name: 'Typing' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Pick the flag' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Play Europe' })).toHaveAttribute(
      'href',
      '/games/flag-pick?region=europe',
    );
  });

  it("shows the player's place on every region, and loads it again for another method", async () => {
    const user = userEvent.setup();
    const ranks = vi.fn<LeaderboardsApi['ranks']>((_modeId, method) =>
      Promise.resolve(
        method === 'click'
          ? [
              { region: null, rank: 5 },
              { region: 'Europe', rank: 1 },
            ]
          : [],
      ),
    );
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries), ranks },
    });
    const region = (name: string) => screen.getByRole('radio', { name });

    await screen.findByText('5th');
    expect(region('Whole world')).toHaveAccessibleDescription('You are 5th');
    expect(region('Europe')).toHaveAccessibleDescription('You are 1st');
    expect(region('Asia')).not.toHaveAccessibleDescription();
    // Gold for 1st only.
    expect(screen.getByText('1st')).toHaveClass('region-scale-first');
    expect(screen.getByText('5th')).not.toHaveClass('region-scale-first');

    await user.click(region('Europe'));
    await user.click(screen.getByRole('radio', { name: 'Typing' }));
    await vi.waitFor(() => expect(ranks).toHaveBeenCalledTimes(2));
    expect(ranks.mock.calls).toEqual([
      ['map-click', 'click'],
      ['map-click', 'type'],
    ]);
    expect(screen.queryByText('5th')).not.toBeInTheDocument();
  });

  it('shows the player as logged out when the session ended on the server (401)', async () => {
    const ranks = () =>
      Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true }));
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries), ranks },
    });
    const main = within(screen.getByRole('main'));
    expect(await main.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(await main.findByRole('list', { name: /Whole world/ })).toHaveTextContent('Bo');
    expect(main.queryByText('(you)')).not.toBeInTheDocument();
  });

  it('shows the board without the places when they can’t be had, and asks for none logged out', async () => {
    const ranks = vi.fn<LeaderboardsApi['ranks']>(() => Promise.reject(unreachable(0)));
    const { unmount } = renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries), ranks },
    });
    expect(await screen.findByRole('list', { name: /Whole world/ })).toHaveTextContent('Bo');
    await vi.waitFor(() => expect(ranks).toHaveBeenCalledOnce());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    unmount();

    renderApp('/leaderboard/map-click', { leaderboards: { board: boardWith(entries), ranks } });
    await screen.findByRole('list', { name: /Whole world/ });
    expect(ranks).toHaveBeenCalledOnce();
  });

  it('loads another board when the player picks another region', async () => {
    const board = boardWith(entries);
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('list', { name: 'Find the country, clicking the map: Whole world' });

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    await screen.findByRole('list', { name: 'Find the country, clicking the map: Africa' });

    expect(board.mock.calls).toEqual([
      ['map-click', 'click', null],
      ['map-click', 'click', 'Africa'],
    ]);
  });

  it('keeps focus on the chosen method or region, so the arrow keys go on', async () => {
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click');
    await screen.findByText('Nobody is here yet.');

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    await user.keyboard('{ArrowRight}');
    await screen.findByRole('heading', { name: 'Find the country, clicking the map: Americas' });
    expect(screen.getByRole('radio', { name: 'Americas' })).toHaveFocus();

    await user.click(screen.getByRole('radio', { name: 'Clicking' }));
    await user.keyboard('{ArrowRight}');
    await screen.findByRole('heading', { name: 'Find the country, typing: Americas' });
    expect(screen.getByRole('radio', { name: 'Typing' })).toHaveFocus();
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
        entries: only('Eve'),
        you: null,
      });
    });
    await act(async () => {
      answers['map-click/click/null']({
        modeId: 'map-click',
        method: 'click',
        region: null,
        entries: only('Wally'),
        you: null,
      });
    });

    expect(
      screen.getByRole('list', { name: 'Find the country, clicking the map: Europe' }),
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
        entries: top,
        you: entry({ rank: 21, username: 'Ann' }),
      });
    });

    const list = screen.getByRole('list', { name: /: / });
    expect(rowTexts(list)).toEqual(['1 Bo 0:23.4']);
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

    await screen.findByRole('list', { name: /Whole world/ });
    const peaks = document.querySelector('.board-peaks');
    expect(peaks).toHaveAttribute('aria-hidden', 'true');
    const labels = [...peaks!.querySelectorAll('.board-peak')].map((peak) => [
      peak.querySelector('.board-peak-rank')?.textContent,
      peak.querySelector('.board-peak-label')?.textContent,
    ]);
    expect(labels).toEqual([
      ['2', 'ann'],
      ['1', 'Bo'],
      ['3', 'Cy'],
    ]);
  });

  it('draws as many peaks as there are players, up to three', async () => {
    renderApp('/leaderboard/map-click', {
      leaderboards: { board: boardWith([entry({ username: 'Bo' })]) },
    });

    await screen.findByRole('list', { name: /Whole world/ });
    expect(document.querySelectorAll('.board-peak')).toHaveLength(1);
  });

  it("marks the player's own row, ignoring case", async () => {
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries) },
    });

    const list = await screen.findByRole('list', { name: /Whole world/ });
    expect(rowTexts(list)).toEqual(['1 Bo 0:23.4', '1 ann (you) 0:23.4', '3 Cy 9/10 · 1:15.0']);
    // Other players' names lead to their pages, the player's own to theirs.
    expect(within(list).getByRole('link', { name: 'Bo' })).toHaveAttribute('href', '/players/Bo');
    expect(within(list).getByRole('link', { name: 'ann' })).toHaveAttribute('href', '/me');
  });

  it("shows every player's island, in the table and on the hills", async () => {
    renderApp('/leaderboard/map-click', { leaderboards: { board: boardWith(entries) } });

    const list = await screen.findByRole('list', { name: /Whole world/ });
    const marks = [...list.querySelectorAll('.island-mark')];
    expect(marks).toHaveLength(entries.length);
    // Hidden from screen readers: the name beside it says who it is.
    for (const mark of marks) expect(mark).toHaveAttribute('aria-hidden', 'true');
    await vi.waitFor(() =>
      expect(list.querySelectorAll('.island-mark path')).toHaveLength(entries.length),
    );
    for (const peak of document.querySelectorAll('.board-peak')) {
      expect(peak.querySelector('.island-mark path')).not.toBeNull();
    }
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

    const list = await screen.findByRole('list', { name: /Whole world/ });
    expect(rowTexts(list)).toEqual([
      '1 Bo 0:23.4',
      '2 Di 0:24.9 +1.5 s',
      // Not perfect: ranked behind every perfect round, so no gap is shown.
      '3 Cy 9/10 · 0:21.0',
    ]);
  });

  it("draws a mark behind the player's own row, and a gold one on their hill only when 1st", async () => {
    const own = (rank: number) => [
      entry({ username: rank === 1 ? 'Ann' : 'Bo' }),
      entry({ rank: 2, username: rank === 1 ? 'Bo' : 'Ann', durationMs: 30_000 }),
    ];
    const { unmount } = renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(own(2)) },
    });
    const list = await screen.findByRole('list', { name: /Whole world/ });
    expect(list.querySelectorAll('.ink')).toHaveLength(1);
    expect(list.querySelector('.board-row--you .ink')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.board-peaks .ink')).toBeNull();
    unmount();

    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(own(1)) },
    });
    await screen.findByRole('list', { name: /Whole world/ });
    expect(document.querySelectorAll('.board-peaks .ink')).toHaveLength(1);
  });

  it("shows the player's place below the top when they aren't in it", async () => {
    const you = entry({ rank: 21, username: 'Ann', score: 6, durationMs: 40_000 });
    renderApp('/leaderboard/map-click', {
      auth: loggedIn,
      leaderboards: { board: boardWith(entries.slice(0, 1), you) },
    });

    const list = await screen.findByRole('list', { name: /Whole world/ });
    // The gap between is hidden from screen readers.
    expect(rowTexts(list)).toEqual(['1 Bo 0:23.4', '21 Ann (you) 6/10 · 0:40.0']);
  });

  it('loads the board again when the player logs out, without their entry', async () => {
    const you = entry({ rank: 21, username: 'Ann' });
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region) =>
      Promise.resolve({ modeId, method, region, entries: entries.slice(0, 1), you }),
    );
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { auth: loggedIn, leaderboards: { board } });
    expect(await screen.findByText(/\(you\)/)).toBeInTheDocument();

    board.mockImplementation((modeId, method, region) =>
      Promise.resolve({
        modeId,
        method,
        region,
        entries: entries.slice(0, 1),
        you: null,
      }),
    );
    await logOutFromHeader(user);

    // Once the new request is made the old board is gone ("Loading…"), so the table
    // found next is the new board's.
    await vi.waitFor(() => expect(board).toHaveBeenCalledTimes(2));
    const list = await screen.findByRole('list', { name: /Whole world/ });
    expect(list).toHaveTextContent('Bo');
    expect(screen.queryByText(/\(you\)/)).not.toBeInTheDocument();
  });

  it('loads the board again for a player who logs in, for their own entry', async () => {
    const board = boardWith(entries);
    const user = userEvent.setup();
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('list', { name: /Whole world/ });
    expect(board).toHaveBeenCalledOnce();

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' }));
    await user.type(screen.getByLabelText('Username'), 'Ann');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    // Back on the board, with the player's row marked.
    const list = await screen.findByRole('list', { name: /Whole world/ });
    expect(await within(list).findByText(/\(you\)/)).toBeInTheDocument();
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
    await screen.findByText('Nobody is here yet.');
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'Log in' })).toBeNull();
  });

  it('says when nobody is on the board yet, and links to the game’s start screen', async () => {
    renderApp('/leaderboard/flag-name?region=asia');

    expect(await screen.findByText('Nobody is here yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play Asia' })).toHaveAttribute(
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

    expect(await screen.findByRole('list', { name: /: / })).toBeInTheDocument();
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
});

describe('Leaderboard link in the header', () => {
  const headerLink = () =>
    within(screen.getByRole('navigation', { name: 'Main' })).findByRole('link', {
      name: 'Leaderboard',
    });

  it('always goes to the first page, also from a round (ADR 0046)', async () => {
    renderApp('/play/capital?region=europe');
    expect(await headerLink()).toHaveAttribute('href', '/leaderboard');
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

describe('LeaderboardScreen while another board loads (ADR 0040)', () => {
  it('keeps the last board, out of reach, while another one loads (ADR 0040)', async () => {
    const user = userEvent.setup();
    let answer = () => {};
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region) => {
      const found = { modeId, method, region, entries, you: null };
      return region === null
        ? Promise.resolve(found)
        : new Promise((resolve) => (answer = () => resolve({ ...found, entries: [entries[2]] })));
    });
    renderApp('/leaderboard/map-click', { leaderboards: { board } });
    await screen.findByRole('list', { name: /Whole world/ });

    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    expect(screen.getByText('Loading the leaderboard…')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /: / })).not.toBeInTheDocument();
    const last = document.querySelector('.leaderboard-last');
    expect(last).toHaveAttribute('inert');
    expect(last).toHaveTextContent('Bo');

    await act(async () => answer());
    expect(rowTexts(screen.getByRole('list', { name: /: / }))).toHaveLength(1);
    expect(document.querySelector('.leaderboard-last')).not.toBeInTheDocument();
  });

  it('does not keep the last board for another player: it may have their "(you)" row', async () => {
    const user = userEvent.setup();
    let calls = 0;
    const you = entry({ rank: 31, username: 'Ann', score: 4 });
    const board = vi.fn<LeaderboardsApi['board']>((modeId, method, region) =>
      ++calls === 1
        ? Promise.resolve({ modeId, method, region, entries, you })
        : new Promise(() => {}),
    );
    renderApp('/leaderboard/map-click', { auth: loggedIn, leaderboards: { board } });
    await screen.findByRole('list', { name: /Whole world/ });

    await logOutFromHeader(user);
    expect(await screen.findByText('Loading the leaderboard…')).toBeInTheDocument();
    expect(document.querySelector('.leaderboard-last')).not.toBeInTheDocument();
    expect(screen.queryByText('(you)')).not.toBeInTheDocument();
  });

  it('puts the picture by the title and no scenery at the hills where there is no room', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width') || query.includes('reduce'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      renderApp('/leaderboard/map-click', { leaderboards: { board: boardWith(entries) } });
      const list = await screen.findByRole('list', { name: /Whole world/ });
      expect(document.querySelector('.boards-top .game-picture')).toBeInTheDocument();
      expect(document.querySelector('.hill-scene')).not.toBeInTheDocument();
      // On a phone the way to play is under the list.
      const play = screen.getByRole('link', { name: 'Play the whole world' });
      expect(list.compareDocumentPosition(play)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
