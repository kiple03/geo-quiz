import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { FillBest } from '../data/fillResults';
import type { RoundsApi, RoundsPage, SavedRound, SettingsBest } from '../data/rounds';
import { gameGroups, isOwnGame } from '../game/games';
import { logOutFromHeader } from '../test/accountMenu';
import { renderApp } from '../test/renderApp';
import { scoresBackState } from './scores/scoresLinks';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

const T0 = Date.parse('2026-12-03T10:00:00Z');

/** Ann's best map: 40 of Europe's 47 in hard mode. */
const fillBest: FillBest = {
  region: 'Europe',
  hard: true,
  played: 4,
  full: 0,
  best: {
    id: 'f1',
    region: 'Europe',
    hard: true,
    found: 40,
    total: 47,
    durationMs: 725_000,
    startedAt: T0,
    finishedAt: T0 + 725_000,
    savedAt: T0 + 725_000,
  },
};

const round = (overrides: Partial<SavedRound>): SavedRound => ({
  id: 'r1',
  modeId: 'map-click',
  method: 'click',
  regions: [],
  territories: false,
  score: 7,
  total: 10,
  startedAt: T0,
  finishedAt: T0 + 42_000,
  savedAt: T0 + 43_000,
  ...overrides,
  durationMs: (overrides.finishedAt ?? T0 + 42_000) - T0,
});

const rounds: SavedRound[] = [
  round({ id: 'r1' }),
  round({
    id: 'r2',
    modeId: 'capital',
    method: 'pick',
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

const best = (played: number, saved: SavedRound, perfect = 0): SettingsBest => ({
  modeId: saved.modeId,
  method: saved.method,
  regions: saved.regions,
  territories: saved.territories,
  played,
  perfect,
  best: saved,
});

/**
 * A table's body rows, each as its cells' text on a wide screen: without the lines that
 * only phones show (`.scores-narrow`) and the lines under a name (`.scores-sub`).
 */
function rowTexts(name: string) {
  const table = screen.getByRole('table', { name });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll('th, td')].map((cell) => {
        const copy = cell.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('.scores-narrow, .scores-sub, .visually-hidden').forEach((line) => {
          line.remove();
        });
        return copy.textContent;
      }),
    );
}

/** The line under each name in a table's rows. */
function subTexts(name: string) {
  const table = screen.getByRole('table', { name });
  return [...table.querySelectorAll('tbody tr')].map(
    (row) => row.querySelector('.scores-sub')?.textContent ?? null,
  );
}

describe('My scores contents (/scores)', () => {
  const bests: SettingsBest[] = [
    best(1, round({ id: 'b3', modeId: 'old-mode', score: 1 })),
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
    best(3, round({ id: 'b1', score: 10 }), 2),
  ];

  it('shows totals, then a line per game in its home page group, with its best round', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: { listMine: onePage(rounds), bests: () => Promise.resolve(bests) },
      fill: { bests: () => Promise.resolve([fillBest]) },
    });

    await screen.findByRole('table', { name: 'Main games' });
    // The second tab of the player's page (ADR 0057).
    expect(screen.getByRole('heading', { level: 2, name: 'Ann' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Scores' })).toHaveAttribute('aria-current', 'page');
    await screen.findByText('best: Europe, hard');
    const totals = document.querySelector('.scores-totals')!;
    // An old mode's rounds count, though it has no line of its own.
    expect(totals).toHaveTextContent('rounds played16');
    expect(totals).toHaveTextContent('perfect rounds2');

    expect(rowTexts('Main games')).toEqual([
      ['Find the country', '10 / 10', '0:42', '3'],
      ['Fill the map', '40 / 47', '12:05', '4'],
      ['Name the capital', '9 / 10', '1:05', '12'],
      ['Whose capital?', 'not played yet', ''],
      ['Name the flag', 'not played yet', ''],
      ['Pick the flag', 'not played yet', ''],
      ['Name the outline', 'not played yet', ''],
      ['Pick the outline', 'not played yet', ''],
    ]);
    expect(subTexts('Main games').slice(0, 3)).toEqual([
      'best: Whole world, by clicking',
      'best: Europe, hard',
      'best: Asia, by picking',
    ]);
    expect(screen.getByRole('link', { name: 'Fill the map' })).toHaveAttribute(
      'href',
      '/scores/fill-the-map',
    );
    expect(screen.getByRole('link', { name: 'Name the capital' })).toHaveAttribute(
      'href',
      '/scores/capital',
    );
  });

  it('shows the three latest rounds, and links to all of them', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      rounds: {
        listMine: onePage([...rounds, round({ id: 'r4', modeId: 'flag-pick', method: 'pick' })]),
      },
    });

    await screen.findByRole('table', { name: 'Latest rounds' });
    expect(rowTexts('Latest rounds').map(([, game, score, time]) => [game, score, time])).toEqual([
      ['Find the country', '7 / 10', '0:42'],
      ['Name the capital', '10 / 10', '3:05'],
      // A mode this version doesn't know shows its id.
      ['old-mode', '7 / 10', '2:10:00'],
    ]);
    expect(subTexts('Latest rounds')).toEqual([
      'by clicking, Whole world',
      'by picking, Africa, Europe',
      'by clicking, Whole world',
    ]);
    const table = screen.getByRole('table', { name: 'Latest rounds' });
    expect(within(table).getAllByRole('row')[1].querySelector('time')).toHaveAttribute(
      'datetime',
      '2026-12-03T10:00:43.000Z',
    );
    expect(screen.getByRole('link', { name: 'All rounds' })).toHaveAttribute(
      'href',
      '/scores/rounds',
    );
  });

  it('says when there are no saved rounds yet, and lists every game as not played', async () => {
    renderApp('/scores', { auth: loggedIn });
    expect(await screen.findByText(/No saved rounds yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'atlas' })).toHaveAttribute('href', '/');
    for (const { group, games } of gameGroups) {
      const titles = games.flatMap((game) =>
        isOwnGame(game) ? [game.title] : game.modes.map(({ title }) => title),
      );
      await waitFor(() =>
        expect(rowTexts(group.label)).toEqual(titles.map((title) => [title, 'not played yet', ''])),
      );
    }
    expect(document.querySelector('.scores-totals')).toHaveTextContent('rounds played0');
  });

  it('counts the letters collected in A to Z, and leads to them (ADR 0077)', async () => {
    renderApp('/scores', {
      auth: loggedIn,
      letterResults: { mine: () => Promise.resolve([{ letter: 'A', found: 1, collected: true }]) },
    });
    const line = await screen.findByRole('link', { name: 'A to Z' });
    expect(line).toHaveAttribute('href', '/games/a-to-z');
    await waitFor(() => expect(line.closest('tr')).toHaveTextContent('1 / 2'));
  });

  it('still shows the latest rounds when the bests cannot be loaded', async () => {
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
    expect(rowTexts('Latest rounds')).toHaveLength(3);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("opens a game's page, and back on the contents puts focus on its line", async () => {
    const user = userEvent.setup();
    renderApp('/scores', {
      auth: loggedIn,
      rounds: { listMine: onePage(rounds), bests: () => Promise.resolve(bests) },
    });

    await user.click(await screen.findByRole('link', { name: 'Name the capital' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Name the capital' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'My scores' }));

    const line = await screen.findByRole('link', { name: 'Name the capital' });
    await act(async () => {});
    expect(line).toHaveFocus();
  });

  it("doesn't scroll to the game's line when the page is opened again by a reload", async () => {
    // The history entry still has the state of "← My scores"; the page goes where it was.
    // jsdom has no scrollIntoView: stand one in.
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      renderApp(
        { pathname: '/scores', state: scoresBackState('capital') },
        {
          auth: loggedIn,
          rounds: { listMine: onePage(rounds), bests: () => Promise.resolve(bests) },
        },
      );
      const line = await screen.findByRole('link', { name: 'Name the capital' });
      await act(async () => {});
      expect(line).toHaveFocus();
      const calls = focus.mock.calls.filter((_, i) => focus.mock.contexts[i] === line);
      expect(calls).toEqual([[{ preventScroll: true }]]);
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      focus.mockRestore();
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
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

    expect(await screen.findByRole('table', { name: 'Latest rounds' })).toBeInTheDocument();
  });

  it('hides the scores after logging out', async () => {
    const user = userEvent.setup();
    renderApp('/scores', { auth: loggedIn, rounds: { listMine: onePage(rounds) } });
    await screen.findByRole('table', { name: 'Latest rounds' });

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
});

describe("A game's scores (/scores/:modeId)", () => {
  const capital = (overrides: Partial<SavedRound>) =>
    round({ modeId: 'capital', method: 'pick', ...overrides });

  it('shows a record sheet: regions down, answer methods across, time over score', async () => {
    const listMine = vi.fn(onePage([capital({ id: 'c1' })]));
    renderApp('/scores/capital', {
      auth: loggedIn,
      rounds: {
        listMine,
        bests: () =>
          Promise.resolve([
            best(2, capital({ id: 'c1', regions: ['Europe'], score: 9, finishedAt: T0 + 31_000 })),
            best(1, capital({ id: 'c2', method: 'type', score: 6 })),
            best(4, capital({ id: 'c3', regions: ['Africa', 'Asia'], score: 8 })),
            best(5, capital({ id: 'c4', regions: ['Asia', 'Europe'], score: 10 })),
            // Another game's best isn't on this sheet.
            best(9, round({ id: 'm1', regions: ['Asia'], score: 10 })),
          ]),
      },
    });

    const name = 'Name the capital: best round per region and answer method';
    await screen.findByRole('table', { name });
    expect(listMine).toHaveBeenCalledWith({ modeId: 'capital' });
    expect(screen.getByText(/12 rounds played/)).toBeInTheDocument();
    const table = screen.getByRole('table', { name });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Region', 'Picking from four', 'Typing']);
    expect(rowTexts(name)).toEqual([
      ['Whole world', '—', '0:426 of 10'],
      ['Africa', '—', '—'],
      ['Americas', '—', '—'],
      ['Asia', '—', '—'],
      ['Europe', '0:319 of 10', '—'],
      ['Oceania', '—', '—'],
      // Shown once played: the best of any regions together.
      ['Several regions', '0:4210 of 10', '—'],
    ]);
    // Screen readers hear "not played" for the dash.
    expect(within(table).getAllByText('not played')).toHaveLength(11);
    // "World" on phones, in place of the full name.
    const world = within(table).getByRole('rowheader', { name: /^Whole world/ });
    expect(world.querySelector('.scores-narrow')).toHaveTextContent('World');
  });

  it('keeps rounds with territories on a sheet of their own (ADR 0027)', async () => {
    const user = userEvent.setup();
    renderApp('/scores/capital', {
      auth: loggedIn,
      rounds: {
        listMine: onePage([
          capital({ id: 'c2', regions: ['Europe'], territories: true }),
          capital({ id: 'c1', regions: ['Europe'] }),
        ]),
        bests: () =>
          Promise.resolve([
            best(1, capital({ id: 'c1', regions: ['Europe'], score: 9 })),
            best(1, capital({ id: 'c2', regions: ['Europe'], territories: true, score: 7 })),
          ]),
      },
    });

    const name = 'Name the capital: best round per region and answer method';
    await screen.findByRole('table', { name });
    expect(screen.getByRole('radio', { name: 'Countries only' })).toBeChecked();
    expect(rowTexts(name)[4]).toEqual(['Europe', '0:429 of 10', '—']);
    // The round itself says so.
    expect(screen.getByText('Europe, with territories')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'With territories' }));
    const withTerritories = `${name}, with territories`;
    await screen.findByRole('table', { name: withTerritories });
    expect(rowTexts(withTerritories)[4]).toEqual(['Europe', '0:427 of 10', '—']);
  });

  it('opens on the territories sheet for a game played only with territories', async () => {
    const user = userEvent.setup();
    renderApp('/scores/capital', {
      auth: loggedIn,
      rounds: {
        listMine: onePage([capital({ id: 'c1', regions: ['Europe'], territories: true })]),
        bests: () =>
          Promise.resolve([
            best(1, capital({ id: 'c1', regions: ['Europe'], territories: true, score: 7 })),
          ]),
      },
    });

    const name = 'Name the capital: best round per region and answer method';
    const withTerritories = `${name}, with territories`;
    await screen.findByRole('table', { name: withTerritories });
    expect(screen.getByRole('radio', { name: 'With territories' })).toBeChecked();
    expect(rowTexts(withTerritories)[4]).toEqual(['Europe', '0:427 of 10', '—']);

    // Countries only can still be chosen, and stays chosen.
    await user.click(screen.getByRole('radio', { name: 'Countries only' }));
    await screen.findByRole('table', { name });
    expect(screen.getByRole('radio', { name: 'Countries only' })).toBeChecked();
    expect(rowTexts(name)[4]).toEqual(['Europe', '—', '—']);
  });

  it('shows no countries choice to a player who never played with territories', async () => {
    renderApp('/scores/capital', {
      auth: loggedIn,
      rounds: {
        listMine: onePage([capital({ id: 'c1' })]),
        bests: () => Promise.resolve([best(1, capital({ id: 'c1' }))]),
      },
    });
    await screen.findByRole('table', {
      name: 'Name the capital: best round per region and answer method',
    });
    expect(screen.queryByRole('group', { name: 'Countries' })).not.toBeInTheDocument();
  });

  it("lists the game's rounds five at a time, moving focus to the first new one", async () => {
    const user = userEvent.setup();
    const seven = Array.from({ length: 7 }, (_, i) =>
      capital({ id: `c${i}`, regions: i % 2 ? ['Asia'] : [], savedAt: T0 - i * 60_000 }),
    );
    renderApp('/scores/capital', { auth: loggedIn, rounds: { listMine: onePage(seven) } });

    await screen.findByRole('table', { name: 'Rounds' });
    expect(rowTexts('Rounds')).toHaveLength(5);
    expect(rowTexts('Rounds')[1].slice(1)).toEqual(['Asia', '7 / 10', '0:42']);
    expect(subTexts('Rounds')[1]).toBe('by picking');

    await user.click(screen.getByRole('button', { name: 'Show 5 more' }));
    expect(rowTexts('Rounds')).toHaveLength(7);
    await act(async () => {});
    const table = screen.getByRole('table', { name: 'Rounds' });
    expect(within(table).getAllByRole('row')[6]).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Show 5 more' })).not.toBeInTheDocument();
  });

  it('offers to play a game never played', async () => {
    renderApp('/scores/flag-pick', { auth: loggedIn });
    expect(await screen.findByText(/Not played yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play Pick the flag' })).toHaveAttribute(
      'href',
      '/games/flag-pick',
    );
  });

  it('says so for a game that does not exist', () => {
    renderApp('/scores/atlantis', { auth: loggedIn });
    expect(screen.getByText('There is no game called “atlantis”.')).toBeInTheDocument();
  });
});

describe('All rounds (/scores/rounds)', () => {
  it('lists every round, newest first, and filters them by game in the URL', async () => {
    const user = userEvent.setup();
    const listMine = vi.fn(({ modeId }: { modeId?: string } = {}) =>
      Promise.resolve({
        rounds: rounds.filter((r) => modeId === undefined || r.modeId === modeId),
        next: null,
      }),
    );
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await screen.findByRole('table', { name: 'All rounds' });
    expect(rowTexts('All rounds').map(([, game]) => game)).toEqual([
      'Find the country',
      'Name the capital',
      'old-mode',
    ]);
    const filter = screen.getByRole('combobox', { name: 'Game' });
    await user.selectOptions(filter, 'Name the capital');

    await vi.waitFor(() => expect(rowTexts('All rounds')).toHaveLength(1));
    expect(listMine).toHaveBeenLastCalledWith({ modeId: 'capital' });
    // The same field, still focused: it stays while the game's rounds load.
    expect(filter).toBeInTheDocument();
    expect(filter).toHaveValue('capital');
    expect(filter).toHaveFocus();
  });

  it('can try again when the server could not be reached', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }))
      .mockResolvedValueOnce({ rounds, next: null });
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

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
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading your scores…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'All rounds' })).toHaveFocus();
  });

  it('shows the player as logged out when the session ended on the server (401)', async () => {
    renderApp('/scores/rounds', {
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
    renderApp('/scores/rounds', {
      auth: loggedIn,
      rounds: {
        listMine: () => Promise.reject(new ApiError('boom', { status: 500, reachedApi: true })),
      },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong loading your scores.',
    );
  });

  it('loads the next page when the rounds shown run out, and moves focus to the first new one', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 2), next: 'r2' })
      .mockResolvedValueOnce({ rounds: rounds.slice(2), next: null });
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));

    await screen.findByText('old-mode');
    expect(listMine).toHaveBeenLastCalledWith({ before: 'r2' });
    expect(rowTexts('All rounds').map(([, game]) => game)).toEqual([
      'Find the country',
      'Name the capital',
      'old-mode',
    ]);
    expect(screen.queryByRole('button', { name: 'Show 5 more' })).not.toBeInTheDocument();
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
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));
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
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Can’t reach the server right now, so no more rounds can be shown.',
    );
    expect(rowTexts('All rounds')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Show 5 more' }));
    await vi.waitFor(() => expect(rowTexts('All rounds')).toHaveLength(2));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(listMine).toHaveBeenLastCalledWith({ before: 'r1' });
  });

  it('shows the player as logged out when the next page gets a 401', async () => {
    const user = userEvent.setup();
    const listMine = listMineMock()
      .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
      .mockRejectedValueOnce(new ApiError('Log in first.', { status: 401, reachedApi: true }));
    renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

    await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));

    expect(await screen.findByText(/to see your saved scores/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  describe('a "Show more" answer from before logging out and in again', () => {
    /** Logs out and back in as the same player, so the page's request is the same. */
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
      renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

      await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));
      await logOutAndIn(user);
      await screen.findByText('old-mode');
      await act(async () => {
        rejectPage(new ApiError('Log in first.', { status: 401, reachedApi: true }));
      });

      // Still logged in.
      expect(screen.getByRole('button', { name: 'Ann, account menu' })).toBeInTheDocument();
      expect(rowTexts('All rounds')).toHaveLength(3);
    });

    it('is not added to the new list', async () => {
      const user = userEvent.setup();
      let resolvePage: (page: RoundsPage) => void = () => {};
      let resolveNewList: (page: RoundsPage) => void = () => {};
      const listMine = listMineMock()
        .mockResolvedValueOnce({ rounds: rounds.slice(0, 1), next: 'r1' })
        .mockReturnValueOnce(new Promise((resolve) => (resolvePage = resolve)))
        .mockReturnValueOnce(new Promise((resolve) => (resolveNewList = resolve)));
      renderApp('/scores/rounds', { auth: loggedIn, rounds: { listMine } });

      await user.click(await screen.findByRole('button', { name: 'Show 5 more' }));
      await logOutAndIn(user);
      await screen.findByText('Loading your scores…');
      await act(async () => resolvePage({ rounds: [round({ id: 'late' })], next: null }));
      await act(async () => resolveNewList({ rounds: rounds.slice(0, 2), next: 'r2' }));

      expect(rowTexts('All rounds').map(([, game]) => game)).toEqual([
        'Find the country',
        'Name the capital',
      ]);
      expect(screen.getByRole('button', { name: 'Show 5 more' })).toBeInTheDocument();
    });
  });
});
