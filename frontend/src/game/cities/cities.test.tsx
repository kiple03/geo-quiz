import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { Link, useNavigate } from 'react-router';
import { BACK_FROM_AUTH } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import type { CityRoundToSave } from '../../data/cityResults';
import { logOutFromHeader } from '../../test/accountMenu';
import { renderApp } from '../../test/renderApp';
import { newCityRound, nextCity, withGuess, type CityRound } from './cityRound';
import { rulesOf } from './cityRules';
import { finishedCities, keepCities, waitingCities } from './keptCities';

const PLAY = '/play/find-the-city';
const START = '/games/find-the-city';
const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const options = (extra: Parameters<typeof renderApp>[1] = {}) => ({ auth: loggedIn, ...extra });

const map = () => screen.findByRole('application');
const city = () => document.querySelector('.map-click-prompt strong')!.textContent;
const button = (name: string) => screen.getByRole('button', { name });

/** A guess with the keyboard: the first arrow puts the marker in the middle of the map. */
async function guess(user: UserEvent) {
  (await map()).focus();
  await user.keyboard('{ArrowRight}{Enter}');
}

/** The history entry the results were shown on last. */
const keyShown = () =>
  (
    JSON.parse(sessionStorage.getItem('geo-quiz.shownResults')!) as { entries: string[] }
  ).entries.at(-1)!;

/** Misses every city of the round on screen, and opens its results. */
async function playToTheEnd(user: UserEvent) {
  for (let i = 1; i <= 10; i++) {
    await screen.findByText(`City ${i} of 10`);
    while (screen.queryByRole('button', { name: 'Guess' })) await guess(user);
    await user.click(button(i === 10 ? 'See results' : 'Next city'));
  }
  await screen.findByRole('heading', { name: /Round complete/ });
}

/** A round with the first city found and the second on screen. */
function begun(region: string | null = null): CityRound {
  const names = Array.from({ length: 10 }, (_, i) => `Eville ${i + 1}`);
  const start = newCityRound({ region, choice: 'easy' }, rulesOf('easy'), names);
  return nextCity(withGuess(start, { at: [1, 2], km: 50 }));
}

describe('Find the city', () => {
  it('tells how far off a miss is, shows the country, and the city after the last try', async () => {
    const user = userEvent.setup();
    renderApp(PLAY);
    await map();
    expect(button('Guess')).toHaveAttribute('aria-disabled', 'true');
    // Without a marker nothing is guessed.
    await user.click(button('Guess'));
    expect(screen.getByRole('img', { name: '3 tries left' })).toBeInTheDocument();

    await guess(user);
    expect(screen.getByRole('img', { name: '2 tries left' })).toBeInTheDocument();
    expect(screen.getByText(/^It’s/)).toHaveTextContent(/It’s [\d\s]+km to the \w/);
    expect(screen.queryByText('Alphaland')).not.toBeInTheDocument();
    await user.click(button('Show country'));
    expect(screen.getByText('Alphaland')).toBeInTheDocument();
    expect(await map()).toHaveFocus();

    await guess(user);
    await guess(user);
    expect(screen.getByText(/^Your last marker was/)).toBeInTheDocument();
    const first = city();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('City 2 of 10')).toBeInTheDocument();
    expect(city()).not.toBe(first);
    expect(screen.queryByText('Alphaland')).not.toBeInTheDocument();
  });

  it('says where the keyboard’s marker is', async () => {
    const user = userEvent.setup();
    renderApp(PLAY);
    (await map()).focus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByText(/^\w+, \d+° (north|south), \d+° (east|west)$/)).toBeInTheDocument();
  });

  it('counts a finished round once, and offers a logged-out player to save it', async () => {
    const user = userEvent.setup();
    const countGame = vi.fn(() => Promise.resolve());
    const save = vi.fn((round: CityRoundToSave) =>
      Promise.resolve([
        {
          region: round.region,
          level: round.level,
          found: 0,
          tries: 30,
          km: 9,
          savedAt: Date.now(),
        },
      ]),
    );
    const view = renderApp(PLAY, { cityResults: { countGame, save } });
    await playToTheEnd(user);
    expect(countGame).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
    expect(screen.getAllByText('Not found')).toHaveLength(10);
    expect(document.title).toBe('0 of 10 · Find the city · Easy — Paper Globe');

    // It waits for them while they log in.
    await user.click(within(document.querySelector('.results-save')!).getByText('Log in'));
    await user.type(await screen.findByLabelText('Username'), 'Ann');
    await user.type(screen.getByLabelText('Password'), 'a long password');
    await user.click(
      within(document.querySelector('.app-main')!).getByRole('button', { name: 'Log in' }),
    );
    await screen.findByRole('heading', { name: /Round complete/ });
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const sent = save.mock.calls[0][0];
    expect(sent).toMatchObject({ region: null, level: 'easy' });
    expect(sent.cities.map(({ guesses }) => guesses.length)).toEqual(Array(10).fill(3));
    expect(countGame).toHaveBeenCalledOnce();

    // A reload shows them again, though the page was opened by logging in.
    await screen.findByText(/Saved|Your best here/);
    const entry = keyShown();
    view.unmount();
    renderApp(
      { pathname: PLAY, key: entry, state: BACK_FROM_AUTH },
      { ...options(), cityResults: { countGame, save } },
    );
    await screen.findByRole('heading', { name: /Round complete/ });
    expect(save).toHaveBeenCalledOnce();
  });

  it('saves a logged-in player’s round, and says what their best is', async () => {
    const user = userEvent.setup();
    renderApp(
      PLAY,
      options({
        cityResults: {
          bests: () => Promise.resolve([]),
          save: () =>
            Promise.resolve([
              { region: null, level: 'easy', found: 8, tries: 14, km: 1234, savedAt: Date.now() },
            ]),
        },
      }),
    );
    await playToTheEnd(user);
    expect(
      await screen.findByText(/Your best here is still 8 of 10 in 14.tries, 1.234.km.off/),
    ).toBeInTheDocument();
    expect(screen.queryByText('New best')).not.toBeInTheDocument();
  });

  it('says so when it beats the best before', async () => {
    const user = userEvent.setup();
    const before = {
      region: null,
      level: 'easy',
      found: 0,
      tries: 30,
      km: 9_999_999,
      savedAt: 1,
    } as const;
    renderApp(PLAY, options({ cityResults: { bests: () => Promise.resolve([before]) } }));
    await playToTheEnd(user);
    expect(await screen.findByText('New best')).toBeInTheDocument();
  });

  it('leaves a new round alone when the save of the one before answers late', async () => {
    const user = userEvent.setup();
    let answer: (bests: []) => void = () => {};
    const save = vi.fn(() => new Promise<[]>((resolve) => (answer = resolve)));
    renderApp(PLAY, options({ cityResults: { save } }));
    await playToTheEnd(user);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    await user.click(button('Play again'));
    await guess(user);
    await act(async () => answer([]));
    expect(waitingCities('Ann')?.round.index).toBe(0);
  });

  it('keeps a round finished after its player was logged out for them only', async () => {
    const user = userEvent.setup();
    const names = begun().cities;
    let round = newCityRound({ region: null, choice: 'easy' }, rulesOf('easy'), names);
    for (let i = 0; i < 10; i++) {
      round = withGuess(round, { at: [1, 2], km: 50 });
      if (i < 9) round = nextCity(round);
    }
    keepCities(round, 'Ann', 'old');
    renderApp(PLAY);
    await user.click(await screen.findByRole('button', { name: 'See results' }));
    await screen.findByText(/to save this round/);
    const settings = { region: null, choice: 'easy' } as const;
    expect(finishedCities(settings, 'Bob')).toBeUndefined();
    expect(finishedCities(settings, 'Ann')).toBeDefined();
  });

  it('never skips the answer when the button is clicked twice', async () => {
    const user = userEvent.setup();
    renderApp(PLAY);
    for (let i = 0; i < 2; i++) await guess(user);
    (await map()).focus();
    await user.keyboard('{ArrowRight}');
    await user.dblClick(button('Guess'));
    expect(screen.getByText(/^Your last marker was/)).toBeInTheDocument();
    expect(screen.getByText('City 1 of 10')).toBeInTheDocument();
  });

  it('can be tried again when saving fails', async () => {
    const user = userEvent.setup();
    const save = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('Oops', { status: 500, reachedApi: true }))
      .mockResolvedValue([]);
    renderApp(PLAY, options({ cityResults: { save } }));
    await playToTheEnd(user);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('never saves a round by the player’s own rules', async () => {
    const user = userEvent.setup();
    const save = vi.fn(() => Promise.resolve([]));
    renderApp(START, options({ cityResults: { save } }));
    await user.click(await screen.findByRole('radio', { name: 'Custom' }));
    await user.click(screen.getByRole('radio', { name: '1' }));
    await user.click(screen.getByRole('link', { name: 'Start the round' }));
    await map();
    expect(screen.getByRole('img', { name: '1 try left' })).toBeInTheDocument();
    await playToTheEnd(user);
    expect(save).not.toHaveBeenCalled();
    expect(document.querySelector('.results-save')).toBeNull();
  });

  it('goes back to the atlas after a round, with the region picked for the next one', async () => {
    const user = userEvent.setup();
    renderApp(PLAY);
    await playToTheEnd(user);
    const atlas = () => screen.getByRole('link', { name: 'Back to the atlas' });
    expect(atlas()).toHaveAttribute('href', '/');
    await user.click(screen.getByRole('radio', { name: /^Europe/ }));
    expect(atlas()).toHaveAttribute('href', '/?region=europe');
    await user.click(atlas());
    expect(await screen.findByRole('heading', { name: 'Main games' })).toBeInTheDocument();
  });

  it('keeps the territories setting on the way back to the atlas', async () => {
    sessionStorage.setItem('geo-quiz.atlasSearch', 'territories=on');
    const user = userEvent.setup();
    renderApp(PLAY);
    await playToTheEnd(user);
    await user.click(screen.getByRole('radio', { name: /^Europe/ }));
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe&territories=on',
    );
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
    renderApp(PLAY, { beside: <Beside /> });
    await playToTheEnd(user);
    await user.click(screen.getByText('Away'));
    await screen.findByRole('heading', { name: 'Settings' });
    await user.click(screen.getByText('Browser back'));
    await screen.findByRole('heading', { name: /Round complete/ });
    await user.click(button('Play again'));
    expect(await screen.findByText('City 1 of 10')).toBeInTheDocument();
  });
});

describe('a round of Find the city left unfinished', () => {
  it('waits on the home page and the start page, and goes on where it was', async () => {
    const user = userEvent.setup();
    keepCities(begun('Europe'), undefined, 'old');
    renderApp('/');
    const strip = await screen.findByRole('region', { name: 'Your waiting round' });
    expect(strip).toHaveTextContent('Find the city · Europe · Easy');
    expect(strip).toHaveTextContent('city 2 of 10');
    await user.click(within(strip).getByRole('link', { name: 'Go on with the round' }));
    expect(await screen.findByText('City 2 of 10')).toBeInTheDocument();
    expect(city()).toBe('Eville 2');

    await user.click(screen.getByRole('link', { name: 'Leave round' }));
    expect(await screen.findByText(/Your round is waiting at city/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Start a new round' }));
    expect(await screen.findByText('City 1 of 10')).toBeInTheDocument();
  });

  it('is said to be dropped by starting one with other settings', async () => {
    keepCities(begun('Europe'), undefined, 'old');
    renderApp(`${START}?level=hard`);
    expect(
      await screen.findByText(/Starting drops your waiting round: Europe, easy/),
    ).toBeVisible();
  });

  it('is not offered when one of its cities is gone', async () => {
    const round = begun('Europe');
    keepCities({ ...round, cities: ['Atlantis', ...round.cities.slice(1)] }, undefined, 'old');
    renderApp(`${START}?region=europe`);
    await waitFor(() =>
      expect(screen.queryByText(/Your round is waiting/)).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole('link', { name: 'Start the round' })).toBeInTheDocument();
  });

  it('is kept only once a guess is made', async () => {
    const user = userEvent.setup();
    renderApp(PLAY);
    await map();
    expect(waitingCities(undefined)).toBeUndefined();
    await guess(user);
    expect(waitingCities(undefined)?.round.index).toBe(0);
  });

  it('is never another player’s', async () => {
    keepCities(begun(), 'Bob', 'old');
    renderApp(PLAY, options());
    expect(await screen.findByText('City 1 of 10')).toBeInTheDocument();
    expect(waitingCities('Ann')).toBeUndefined();
  });

  it('leaves for the start page at Log out, and waits for its player (ADR 0079)', async () => {
    const user = userEvent.setup();
    keepCities(begun(), 'Ann', 'old');
    renderApp(PLAY, options());
    expect(await screen.findByText('City 2 of 10')).toBeInTheDocument();
    await logOutFromHeader(user);
    expect(await screen.findByRole('link', { name: 'Start the round' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(screen.queryByRole('region', { name: /^Your waiting/ })).not.toBeInTheDocument();
    expect(waitingCities(undefined)).toBeUndefined();
    expect(waitingCities('Ann')).toBeDefined();
  });
});

describe('the best in Find the city', () => {
  const bests = () =>
    Promise.resolve([
      { region: 'Europe', level: 'easy' as const, found: 9, tries: 14, km: 2345, savedAt: 1 },
      { region: null, level: 'hard' as const, found: 6, tries: 20, km: 4567, savedAt: 1 },
    ]);

  it('is on the start page of its settings', async () => {
    renderApp(`${START}?region=europe`, options({ cityResults: { bests } }));
    expect(await screen.findByText(/^9 of 10 in 14.tries, 2.345.km.off$/)).toBeInTheDocument();
  });

  it('is on the home page’s tile, and leads there from My scores', async () => {
    const { unmount } = renderApp('/', options({ cityResults: { bests } }));
    expect(await screen.findByText('Best 6 of 10, hard')).toBeInTheDocument();
    unmount();
    renderApp('/scores', options({ cityResults: { bests } }));
    const line = (await screen.findByRole('link', { name: 'Find the city' })).closest('tr')!;
    await waitFor(() => expect(line).toHaveTextContent('best: Europe, easy9 / 10'));
    expect(within(line).getByRole('link')).toHaveAttribute('href', `${START}?region=europe`);
  });
});
