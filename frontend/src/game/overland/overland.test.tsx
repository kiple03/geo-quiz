import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { Link, useNavigate } from 'react-router';
import countriesRaw from '../../../public/data/countries.json?raw';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { ApiError } from '../../data/api';
import type { JourneyToSave } from '../../data/overlandResults';
import { parseCountries, parseWorld } from '../../data/validate';
import { logOutFromHeader } from '../../test/accountMenu';
import { renderApp } from '../../test/renderApp';
import type { Journey } from './journey';
import { journeySlot } from './keptJourney';

const PLAY = '/play/overland?length=short';
const START = '/games/overland';
const countries = parseCountries(JSON.parse(countriesRaw));
const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

type Options = NonNullable<Parameters<typeof renderApp>[1]>;
/** The real countries, whose borders the game is about. */
const render = (path: string, options: Options = {}) =>
  renderApp(path, { loaders: { countries: () => Promise.resolve(countries) }, ...options });

/** Portugal to Germany: by Spain and France. */
const portugalToGermany = (named: Journey['named'] = []): Journey => ({
  length: 'short',
  from: 'PRT',
  to: 'DEU',
  perfect: 2,
  named,
  clock: { kind: 'stopped', ms: 5000 },
});
/** One left with Peru named, which didn't border, so it goes on. */
const keepBegun = (owner?: string) =>
  journeySlot.keep(portugalToGermany([{ id: 'PER', ok: false }]), owner, 'old');

const field = () => screen.findByRole('textbox', { name: 'Type a country' });
const message = () => document.querySelector('.fill-message')!;
const count = () => document.querySelector('.fill-count')!.textContent;
const name = async (user: UserEvent, country: string) =>
  user.type(await field(), `${country}{Enter}`);
const results = () => screen.findByRole('heading', { name: /^Overland, / });

async function arrive(user: UserEvent) {
  await name(user, 'Spain');
  await name(user, 'France');
  await results();
}

describe('Overland', () => {
  it('starts a journey of the length in the address, and never says how long a perfect one is', async () => {
    render(PLAY);
    await field();
    expect(count()).toBe('0countries');
    expect(document.title).toBe('Overland · Short — Paper Globe');
    expect(document.querySelector('.overland-ends')).toHaveTextContent(/^Start .+Goal /);
    expect(screen.queryByText(/perfect/i)).not.toBeInTheDocument();
  });

  it('counts a country that borders and one that doesn’t, and nothing else', async () => {
    const user = userEvent.setup();
    keepBegun();
    render(PLAY);
    await name(user, 'Spain');
    expect(message()).toHaveTextContent('✓ Spain');
    expect(count()).toBe('2countries');
    await name(user, 'Egypt');
    expect(message()).toHaveTextContent('✗ Egypt doesn’t border your route');
    expect(count()).toBe('3countries');
    const named = screen.getByRole('list', { name: 'Countries named' });
    expect(within(named).getByRole('img', { name: 'Egypt, not on your route' })).toBeVisible();

    // Free: named already, an end, a territory, no country, and a wrong spelling.
    for (const [typed, answer] of [
      ['Spain', 'You already have Spain'],
      ['Germany', 'You already have Germany'],
      ['Morocco', 'Ceuta and Melilla don’t count as a border'],
      ['Greenland', 'Greenland is a territory'],
      ['Atlantis', 'No country with that name'],
      ['Slovena', 'Close! It’s spelled Slovenia'],
    ]) {
      await user.clear(await field());
      await name(user, typed);
      expect(message()).toHaveTextContent(answer);
      expect(count()).toBe('3countries');
    }
    expect(screen.queryByText(/perfect/i)).not.toBeInTheDocument();

    // A name typed in full isn't taken before Enter.
    await user.clear(await field());
    await user.type(await field(), 'Italy');
    expect(count()).toBe('3countries');
  });

  it('puts the right spelling in the field, to be sent with Enter', async () => {
    const user = userEvent.setup();
    keepBegun();
    render(PLAY);
    await name(user, 'Belgum');
    await user.keyboard('{Tab}');
    expect(await field()).toHaveValue('Belgium');
    expect(count()).toBe('1country');
    await user.keyboard('{Enter}');
    expect(count()).toBe('2countries');
  });

  it('shows what happened at the end, and the perfect route beside the player’s', async () => {
    const user = userEvent.setup();
    const countGame = vi.fn(() => Promise.resolve());
    keepBegun();
    render(PLAY, { overlandResults: { countGame } });
    await name(user, 'Spain');
    await name(user, 'Andorra');
    await name(user, 'France');
    await results();
    expect(screen.getByRole('heading', { name: /^Overland, / })).toHaveAccessibleName(
      /you arrived: 4 countries, the best possible is 2, in \d+:\d\d/,
    );
    // Two bars: four blocks over two, and nothing calls it perfect.
    const blocks = [...document.querySelectorAll('.overland-blocks')].map(
      (bar) => bar.children.length,
    );
    expect(blocks).toEqual([4, 2]);
    expect(screen.queryByText('Perfect route')).not.toBeInTheDocument();
    const log = screen.getByRole('list', { name: 'Your countries' });
    const rows = within(log).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Didn’t border your route');
    expect(rows[2]).toHaveTextContent('A detour');
    // With the detour theirs isn't a perfect one, so that is shown beside it.
    expect(screen.queryByRole('list', { name: 'Best route' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Best route', pressed: false }));
    expect(screen.getByRole('list', { name: 'Best route' })).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Your countries' })).not.toBeInTheDocument();
    expect(countGame).toHaveBeenCalledOnce();
  });

  it('stamps a perfect route once, and shows no other if there is only one', async () => {
    const user = userEvent.setup();
    journeySlot.keep(portugalToGermany([{ id: 'ESP', ok: true }]), undefined, 'old');
    render(PLAY);
    await name(user, 'France');
    await results();
    expect(screen.getAllByText(/perfect route/i)).toHaveLength(1);
    // Its line on the map is green.
    expect(
      document.querySelector('.overland-results--perfect .overland-line--mine'),
    ).not.toBeNull();
    expect(screen.queryByRole('button', { name: /^Best route/ })).not.toBeInTheDocument();
  });

  it('selects the last time a country was named when its number on the map is clicked', async () => {
    const user = userEvent.setup();
    journeySlot.keep(
      { ...portugalToGermany([{ id: 'FRA', ok: false }]), to: 'POL', perfect: 3 },
      undefined,
      'old',
    );
    // The real map: the fixture's has none of these countries.
    render(PLAY, {
      loaders: {
        countries: () => Promise.resolve(countries),
        world: () => Promise.resolve(parseWorld(JSON.parse(worldRaw))),
      },
    });
    // France was named too early: it bordered nothing then.
    for (const country of ['Spain', 'France', 'Germany']) await name(user, country);
    await results();
    const rows = within(screen.getByRole('list', { name: 'Your countries' })).getAllByRole(
      'listitem',
    );
    await user.click(document.querySelector('.overland-map [data-at="FRA"]')!);
    expect(rows[2]).toHaveAttribute('aria-current', 'true');
    expect(rows[0]).not.toHaveAttribute('aria-current');
  });

  it('shows all the perfect routes in one list, to choose the way by', async () => {
    const user = userEvent.setup();
    journeySlot.keep(
      {
        ...portugalToGermany([{ id: 'PER', ok: false }]),
        length: 'medium',
        from: 'ESP',
        to: 'GRC',
        perfect: 6,
      },
      undefined,
      'old',
    );
    render('/play/overland');
    await user.click(await screen.findByRole('button', { name: 'Give up' }));
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    await results();
    // One list for all 18: what can be chosen at each step, with one route marked.
    const list = screen.getByRole('list', { name: 'Best routes' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    const route = () =>
      within(list)
        .getAllByRole('button', { pressed: true })
        .map((country) => country.textContent);
    expect(route()).toHaveLength(6);
    for (const country of ['Italy', 'Germany']) {
      await user.click(within(list).getByRole('button', { name: country }));
      expect(route()).toHaveLength(6);
      expect(route()[1]).toBe(country);
    }
    await user.click(screen.getByRole('button', { name: 'Your route' }));
    expect(screen.getByRole('button', { name: 'Your route' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('asks before giving up, and never saves a journey given up', async () => {
    const user = userEvent.setup();
    const save = vi.fn(() => Promise.resolve([]));
    keepBegun('Ann');
    render(PLAY, { auth: loggedIn, overlandResults: { save } });
    await user.click(await screen.findByRole('button', { name: 'Give up' }));
    await user.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(await field()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await results()).toHaveAccessibleName(/given up: 2 countries left, in/);
    expect(document.querySelector('.results-figures')).toHaveTextContent('2countries left');
    expect(document.querySelector('.results-save')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves a journey with every country named, and no banner for a new best', async () => {
    const user = userEvent.setup();
    const save = vi.fn((made: JourneyToSave) =>
      Promise.resolve([
        { length: made.length, extra: 1, durationMs: made.durationMs, savedAt: Date.now() },
      ]),
    );
    const bests = () =>
      Promise.resolve([{ length: 'short' as const, extra: 3, durationMs: 9000, savedAt: 1 }]);
    keepBegun('Ann');
    render(PLAY, { auth: loggedIn, overlandResults: { save, bests } });
    await arrive(user);
    expect(await screen.findByText('Saved.')).toBeVisible();
    expect(screen.queryByText('New best')).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0]).toMatchObject({
      length: 'short',
      from: 'PRT',
      to: 'DEU',
      named: ['PER', 'ESP', 'FRA'],
      shown: 0,
    });
  });

  it('shows a country for one extra, once for a double click, and tells the server', async () => {
    const user = userEvent.setup();
    const save = vi.fn<(made: JourneyToSave) => Promise<never[]>>(() => Promise.resolve([]));
    keepBegun('Ann');
    render(PLAY, { auth: loggedIn, overlandResults: { save } });
    await field();
    await user.dblClick(screen.getByRole('button', { name: 'Show a country +1' }));
    expect(message()).toHaveTextContent('Spain, shown for 1 extra');
    expect(count()).toBe('3countries');
    expect(screen.getByRole('img', { name: 'Spain, shown for 1 extra' })).toBeVisible();
    expect(await field()).toHaveFocus();
    await name(user, 'France');
    expect(await results()).toHaveAccessibleName(
      /you arrived: 4 countries, the best possible is 2/,
    );
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Shown to you, 1 extra');
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][0]).toMatchObject({ named: ['PER', 'ESP', 'FRA'], shown: 1 });
  });

  it('says what the best still is, and can be tried again when saving fails', async () => {
    const user = userEvent.setup();
    const save = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('Oops', { status: 500, reachedApi: true }))
      .mockResolvedValue([{ length: 'short', extra: 0, durationMs: 3000, savedAt: 1 }]);
    keepBegun('Ann');
    render(PLAY, { auth: loggedIn, overlandResults: { save } });
    await arrive(user);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Your best here is still perfect route, 0:03/)).toBeVisible();
    expect(screen.queryByText('New best')).not.toBeInTheDocument();
  });

  it('offers a logged-out player to save it, and waits while they log in', async () => {
    const user = userEvent.setup();
    const save = vi.fn(() => Promise.resolve([]));
    keepBegun();
    render(PLAY, { overlandResults: { save } });
    await arrive(user);
    await user.click(within(document.querySelector('.results-save')!).getByText('Log in'));
    await user.type(await screen.findByLabelText('Username'), 'Ann');
    await user.type(screen.getByLabelText('Password'), 'a long password');
    await user.click(
      within(document.querySelector('.app-main')!).getByRole('button', { name: 'Log in' }),
    );
    await results();
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
  });

  it('shows the results again on Back, and starts anew with Play again', async () => {
    const user = userEvent.setup();
    const Beside = () => {
      const navigate = useNavigate();
      return (
        <>
          <Link to="/settings">Away</Link>
          <button onClick={() => navigate(-1)}>Browser back</button>
        </>
      );
    };
    keepBegun();
    render(PLAY, { beside: <Beside /> });
    await arrive(user);
    await user.click(screen.getByText('Away'));
    await screen.findByRole('heading', { name: 'Settings' });
    await user.click(screen.getByText('Browser back'));
    await results();
    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(await screen.findByText('Short journey')).toBeInTheDocument();
    expect(count()).toBe('0countries');
  });
});

describe('a journey left unfinished', () => {
  it('waits on the home page and the start page, and goes on where it was', async () => {
    const user = userEvent.setup();
    keepBegun();
    render('/');
    const strip = await screen.findByRole('region', { name: /^Your waiting/ });
    expect(strip).toHaveTextContent('Overland');
    await user.click(within(strip).getByRole('link', { name: /^Go on/ }));
    await field();
    expect(count()).toBe('1country');
    await user.click(screen.getByRole('link', { name: 'Leave journey' }));
    expect(
      await screen.findByText(
        'Your journey from Portugal to Germany is waiting, with 1 country named.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Start a new journey' }));
    await field();
    expect(count()).toBe('0countries');
  });

  it('is said to be dropped by setting off with another length', async () => {
    keepBegun();
    render(`${START}?length=long`);
    expect(
      await screen.findByText(/Setting off drops your waiting journey: short, Portugal to Germany/),
    ).toBeVisible();
  });

  it('is not offered when the borders changed since', async () => {
    journeySlot.keep(
      { ...portugalToGermany([{ id: 'PER', ok: false }]), perfect: 3 },
      undefined,
      'old',
    );
    render(`${START}?length=short`);
    expect(await screen.findByRole('link', { name: 'Set off' })).toBeInTheDocument();
    expect(screen.queryByText(/is waiting/)).not.toBeInTheDocument();
  });

  it('is never another player’s', async () => {
    keepBegun('Bob');
    render(PLAY, { auth: loggedIn });
    await field();
    expect(count()).toBe('0countries');
  });

  it('leaves for the start page at Log out, and waits for its player (ADR 0079)', async () => {
    const user = userEvent.setup();
    keepBegun('Ann');
    render(PLAY, { auth: loggedIn });
    await field();
    expect(count()).toBe('1country');
    await logOutFromHeader(user);
    expect(await screen.findByRole('link', { name: 'Set off' })).toBeInTheDocument();
    expect(journeySlot.waiting(undefined)).toBeUndefined();
    expect(journeySlot.waiting('Ann')).toBeDefined();
  });
});

describe('the best in Overland', () => {
  const bests = () =>
    Promise.resolve([
      { length: 'short' as const, extra: 0, durationMs: 21_000, savedAt: 1 },
      { length: 'long' as const, extra: 2, durationMs: 95_000, savedAt: 1 },
    ]);
  const options = { auth: loggedIn, overlandResults: { bests } };

  it('is on the start page of its length', async () => {
    render(`${START}?length=long`, options);
    expect(await screen.findByText('2 extra, 1:35')).toBeInTheDocument();
  });

  it('is on the home page’s tile, and leads there from My scores', async () => {
    const { unmount } = render('/', options);
    expect(await screen.findByText('Best perfect route, short')).toBeInTheDocument();
    unmount();
    render('/scores', options);
    const line = (await screen.findByRole('link', { name: 'Overland' })).closest('tr')!;
    await waitFor(() => expect(line).toHaveTextContent('best: short, perfect route'));
    expect(within(line).getByRole('link')).toHaveAttribute('href', `${START}?length=short`);
  });
});
