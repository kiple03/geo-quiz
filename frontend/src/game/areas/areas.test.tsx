import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeAreaResultsApi, fixtureAreaLoaders } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { areaRoundConfig } from './areaGames';

const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const field = (name: string) => screen.findByRole('textbox', { name });

/** Answers the question shown, on the map: right, or with another place. */
async function answer(
  user: ReturnType<typeof userEvent.setup>,
  right: boolean,
  country: 'no' | 'us' = 'us',
) {
  const asked = (await screen.findByText('Find')).parentElement!.textContent.replace('Find', '');
  const areas = await fixtureAreaLoaders.country(country);
  const place = areas.places.find(({ name }) => (name === asked.trim()) === right)!;
  await user.click(document.querySelector(`path[data-id="${place.id}"]`)!);
  return asked.trim();
}

describe('the data', () => {
  it('has the 15 counties and the 50 states, each on a map', async () => {
    for (const [country, count] of [
      ['no', 15],
      ['us', 50],
    ] as const) {
      const { places, maps } = await fixtureAreaLoaders.country(country);
      expect(places).toHaveLength(count);
      expect(areaRoundConfig(country).questionCount).toBe(count);
      const drawn = new Set(
        maps.flatMap((map) => map.objects.world.geometries.map(({ id }) => id)),
      );
      for (const { id } of places) expect(drawn).toContain(id);
    }
  });
});

describe('the start page', () => {
  it('starts on Norway and finding, and keeps the choice in the URL', async () => {
    const user = userEvent.setup();
    renderApp('/games/states-and-counties');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('States and counties');
    expect(screen.getByRole('radio', { name: 'Norway' })).toBeChecked();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Norway',
      'United States',
      'Find the county',
      'Fill the map',
    ]);
    expect(screen.getByRole('radio', { name: 'Find the county' })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Start the round' })).toHaveAttribute(
      'href',
      '/play/states-and-counties',
    );
    await user.click(screen.getByRole('radio', { name: 'United States' }));
    expect(screen.getByRole('radio', { name: 'Find the state' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Fill the map' }));
    expect(screen.getByRole('link', { name: 'Start the map' })).toHaveAttribute(
      'href',
      '/play/states-and-counties?country=us&game=fill',
    );
  });
});

describe('Fill the map', () => {
  it('counts counties as soon as they are typed, and lists them newest first', async () => {
    const user = userEvent.setup();
    renderApp('/play/states-and-counties?game=fill');
    const input = await field('Type a county');
    for (const name of ['oslo', 'more og romsdal', 'troms', 'finnmark'])
      await user.type(input, name);
    const found = screen.getByRole('list', { name: /found/i });
    expect(
      within(found)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Finnmark', 'Troms', 'Møre og Romsdal', 'Oslo']);
  });

  it('knows the Sámi names', async () => {
    const user = userEvent.setup();
    renderApp('/play/states-and-counties?game=fill');
    await user.type(await field('Type a county'), 'romsa');
    expect(screen.getByRole('list', { name: /found/i })).toHaveTextContent('Troms');
  });

  it('takes states on every map, and D.C. on none', async () => {
    const user = userEvent.setup();
    renderApp('/play/states-and-counties?country=us&game=fill');
    const input = await field('Type a state');
    await user.type(input, 'hawaii');
    await user.type(input, 'alaska');
    expect(document.querySelector('.fill-count-n')).toHaveTextContent('2');
    await user.type(input, 'district of columbia{Enter}');
    expect(document.querySelector('.fill-count-n')).toHaveTextContent('2');
  });

  it('saves a finished map, on no leaderboard', async () => {
    const user = userEvent.setup();
    const api = fakeAreaResultsApi();
    const saveFill = vi.fn(api.saveFill);
    renderApp('/play/states-and-counties?game=fill', {
      auth: loggedIn,
      areaResults: { ...api, saveFill },
    });
    await user.type(await field('Type a county'), 'oslo');
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    const sure = screen.queryByRole('button', { name: /yes|give up/i });
    if (sure) await user.click(sure);
    await vi.waitFor(() => expect(saveFill).toHaveBeenCalledOnce());
    expect(saveFill.mock.calls[0][1]).toBe('no');
    expect(saveFill.mock.calls[0][2].found.map(({ id }) => id)).toEqual(['NO-03']);
    const end = within(screen.getByRole('main'));
    expect(await end.findByText(/Saved to/)).toBeInTheDocument();
    expect(end.queryByRole('link', { name: /leaderboard/i })).not.toBeInTheDocument();
  });

  it('only counts a map finished logged out, and tells no place', async () => {
    const user = userEvent.setup();
    const countMap = vi.fn(() => Promise.resolve());
    const wouldRank = vi.fn(() => Promise.resolve(1));
    renderApp('/play/states-and-counties?game=fill', { areaResults: { countMap, wouldRank } });
    await user.type(await field('Type a county'), 'oslo');
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    const sure = screen.queryByRole('button', { name: /yes|give up/i });
    if (sure) await user.click(sure);
    await vi.waitFor(() => expect(countMap).toHaveBeenCalledExactlyOnceWith('no'));
    expect(wouldRank).not.toHaveBeenCalled();
    expect(screen.queryByText(/leaderboard\./)).not.toBeInTheDocument();
  });
});

describe('Find the county', () => {
  it('asks every county once, and saves the round with its place on the country’s list', async () => {
    const user = userEvent.setup();
    const api = fakeAreaResultsApi();
    const saveFind = vi.fn(api.saveFind);
    const save = vi.fn();
    renderApp('/play/states-and-counties?game=find', {
      auth: loggedIn,
      areaResults: { ...api, saveFind },
      rounds: { save },
    });
    const asked = new Set<string>();
    for (let i = 0; i < 15; i++) {
      asked.add(await answer(user, i > 0, 'no'));
      await user.click(screen.getByRole('button', { name: /next|result/i }));
    }
    expect(asked.size).toBe(15);
    expect(
      await screen.findByRole('heading', { name: /Round complete: 14 of 15 right/ }),
    ).toBeInTheDocument();
    await vi.waitFor(() => expect(saveFind).toHaveBeenCalledOnce());
    expect(saveFind.mock.calls[0][1]).toBe('no');
    expect(saveFind.mock.calls[0][2].score).toBe(14);
    // Apart from the countries' rounds.
    expect(save).not.toHaveBeenCalled();
    const main = within(screen.getByRole('main'));
    expect(await main.findByText(/on the Norway leaderboard/)).toHaveTextContent('1st');
    expect(main.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute(
      'href',
      '/leaderboard/states-and-counties',
    );
  });

  it('tells a logged-out player the place the round would have', async () => {
    const user = userEvent.setup();
    const wouldRank = vi.fn(() => Promise.resolve(3));
    renderApp('/play/states-and-counties', { areaResults: { wouldRank } });
    for (let i = 0; i < 15; i++) {
      await answer(user, true, 'no');
      await user.click(screen.getByRole('button', { name: /next|result/i }));
    }
    expect(await screen.findByText(/That would put you/)).toHaveTextContent(
      'That would put you 3rd on the Norway leaderboard.',
    );
    expect(wouldRank).toHaveBeenCalledExactlyOnceWith('no', expect.objectContaining({ score: 15 }));
  });

  it('goes on with a round left in the same country only', async () => {
    const user = userEvent.setup();
    const first = renderApp('/play/states-and-counties?country=us&game=find');
    await answer(user, true);
    first.unmount();
    const other = renderApp('/games/states-and-counties?game=find');
    expect(screen.getByRole('link', { name: 'Start the round' })).toBeInTheDocument();
    expect(
      screen.getByText(/drops your waiting round: Find the state · United States/),
    ).toBeVisible();
    other.unmount();
    renderApp('/games/states-and-counties?country=us&game=find');
    expect(screen.getByRole('link', { name: 'Go on with the round' })).toBeInTheDocument();
  });
});

describe('the leaderboard and My scores', () => {
  const entry = (username: string, found: number, total: number) => ({
    rank: 1,
    username,
    found,
    total,
    durationMs: 31_200,
    savedAt: 0,
  });
  const board = vi.fn((country: string) =>
    Promise.resolve({
      entries: [country === 'us' ? entry('Bo', 48, 50) : entry('Ida', 15, 15)],
      you: null,
      players: 1,
    }),
  );

  it('has one card under "Other modes", which opens the whole list of the country chosen', async () => {
    const user = userEvent.setup();
    renderApp('/leaderboard', { areaResults: { board } });
    const section = await screen.findByRole('region', { name: 'Other modes' });
    expect(await within(section).findByText('Ida')).toBeInTheDocument();
    const title = within(section).getByRole('heading', { level: 3 });
    expect(title).toHaveTextContent('States and counties Find the county');
    await user.click(within(section).getByRole('radio', { name: 'United States' }));
    expect(await within(section).findByText('Bo')).toBeInTheDocument();
    expect(title).toHaveTextContent('States and counties Find the state');
    await user.click(
      within(section).getByRole('link', { name: 'States and counties, whole list' }),
    );
    expect(screen.getByRole('radio', { name: 'United States' })).toBeChecked();
    expect(
      await screen.findByRole('list', { name: 'Find the state: United States' }),
    ).toHaveTextContent('48/50');
    expect(screen.getByRole('link', { name: 'Play United States' })).toHaveAttribute(
      'href',
      '/games/states-and-counties?country=us',
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'States and counties Find the state',
    );
    // A list of its own, without the regions of the other games.
    expect(screen.queryByRole('radio', { name: /Europe/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /All leaderboards/ }));
    expect(
      await screen.findByRole('link', { name: 'States and counties, whole list' }),
    ).toHaveFocus();
  });

  it('shows the best of each country and game', async () => {
    const saved = {
      id: 'a',
      country: 'no',
      game: 'fill',
      score: 12,
      total: 15,
      durationMs: 93_000,
      startedAt: 0,
      finishedAt: 93_000,
      savedAt: 93_000,
    } as const;
    const areaResults = {
      bests: () =>
        Promise.resolve([
          { country: 'no', game: 'fill', played: 2, full: 0, best: saved } as const,
        ]),
      listMine: () => Promise.resolve({ results: [saved], next: null }),
    };
    renderApp('/scores/states-and-counties', { auth: loggedIn, areaResults });
    const sheet = await screen.findByRole('table', { name: /best game per country/ });
    expect(within(sheet).getByRole('row', { name: /Norway/ })).toHaveTextContent('1:3312 of 15');
    expect(screen.getByRole('table', { name: 'Games' })).toHaveTextContent('Norway · Fill the map');
  });
});
