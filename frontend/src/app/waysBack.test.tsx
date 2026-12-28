import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate, type InitialEntry } from 'react-router';
import { hasLoggedOut, noteLoggedIn } from '../auth/loggedOut';
import { ApiError } from '../data/api';
import { addFound, newFillGame, pauseClock } from '../game/fill/fillGame';
import { keepPlayingFill } from '../game/fill/keptGame';
import { fixtureCountries, fakeRoundsApi, fakeFillResultsApi } from '../test/fixtures';
import { logOutFromHeader } from '../test/accountMenu';
import { heldCall } from '../test/heldCall';
import { renderApp } from '../test/renderApp';

const asAnn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

/** The browser's Back button. */
function Back() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Browser back
    </button>
  );
}

function open(path: InitialEntry, options?: Parameters<typeof renderApp>[1]) {
  const user = userEvent.setup();
  renderApp(path, { beside: <Back />, ...options });
  return user;
}

const strip = () => screen.queryByRole('region', { name: /^Your waiting/ });
const click = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
  user.click(screen.getByRole('link', { name }));
const clickNext = () =>
  act(() => screen.getByRole('button', { name: /^(Next question|See results)$/ }).click());

/** Answers the question shown right. */
async function answer(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('application', { name: 'World map' });
  const name = document.querySelector('.map-click-prompt strong')?.textContent;
  const { id } = fixtureCountries.find((c) => c.name === name)!;
  await user.click(document.querySelector(`[data-id="${id}"]`)!);
}

/** Plays a round of Europe (one country) to its results. */
async function finish(user: ReturnType<typeof userEvent.setup>) {
  await answer(user);
  await clickNext();
  await screen.findByRole('heading', { name: /^Round complete/ });
}

describe('The strip with the waiting round (ADR 0052)', () => {
  it('shows where the round stands and leads back to it', async () => {
    const user = open('/play/map-click');
    await answer(user);
    await clickNext();
    expect(strip()).not.toBeInTheDocument();

    await click(user, 'Settings');
    expect(strip()).toHaveTextContent('Find the country Waiting at question 2 of 2');
    await click(user, 'Go on with the round');
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
    expect(strip()).not.toBeInTheDocument();
  });

  it('leaves out a map whose region has changed size since (ADR 0050)', async () => {
    const left = (total: number) =>
      keepPlayingFill(
        pauseClock(addFound(newFillGame({ region: 'Europe', hard: false }, total), 'NOR', 0), 1000),
      );
    const size = fixtureCountries.filter((c) => c.isCountry && c.region === 'Europe').length;
    left(size);
    open('/settings');
    expect(await screen.findByText('Go on with the map')).toBeInTheDocument();
    cleanup();

    left(size + 1);
    open('/settings');
    await waitFor(() => expect(strip()).not.toBeInTheDocument());
    cleanup();
    open('/games/fill-the-map?region=europe');
    expect(await screen.findByRole('link', { name: 'Start the map' })).toBeInTheDocument();
  });

  it('leaves out a round that asks about a country moved out of its region (ADR 0050)', async () => {
    const user = open('/play/map-click?region=europe');
    await screen.findByRole('application', { name: 'World map' });
    await click(user, 'Settings');
    expect(strip()).toBeInTheDocument();
    cleanup();

    const moved = fixtureCountries.map((c) => ({
      ...c,
      region: c.region === 'Europe' ? 'Asia' : c.region,
    }));
    open('/settings', { loaders: { countries: () => Promise.resolve(moved) } });
    await waitFor(() => expect(strip()).not.toBeInTheDocument());
  });

  it('is left out on the round’s own start page, and on log in', async () => {
    const user = open('/play/map-click?region=europe');
    await screen.findByRole('application', { name: 'World map' });

    await click(user, 'Leave round');
    expect(screen.getByRole('link', { name: 'Go on with the round' })).toBeInTheDocument();
    expect(strip()).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Whole world/ }));
    expect(strip()).toHaveTextContent('Find the country · Europe');
    await click(user, 'Log in');
    expect(strip()).not.toBeInTheDocument();
  });

  it('shows the one left last when a round and a map wait', async () => {
    const now = vi.spyOn(Date, 'now');
    const user = open('/play/map-click');
    await screen.findByRole('application', { name: 'World map' });
    await click(user, 'Settings');
    cleanup();

    const later = Date.now() + 60_000;
    now.mockReturnValue(later);
    const settings = { region: null, hard: false };
    const total = fixtureCountries.filter((c) => c.isCountry).length;
    keepPlayingFill(pauseClock(addFound(newFillGame(settings, total), 'AAA', later), later));
    now.mockRestore();
    open('/privacy');
    expect(await screen.findByRole('region', { name: 'Your waiting map' })).toHaveTextContent(
      `Fill the map Waiting at 1 of ${total}`,
    );
    expect(screen.getByRole('link', { name: 'Go on with the map' })).toHaveAttribute(
      'href',
      '/play/fill-the-map',
    );
  });
});

describe('After pressing Log out (ADR 0079)', () => {
  const logIn = async (user: ReturnType<typeof userEvent.setup>, username: string) => {
    await click(user, 'Log in');
    await user.type(await screen.findByLabelText('Username'), username);
    await user.type(screen.getByLabelText('Password'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await screen.findByRole('button', { name: `${username}, account menu` });
    // Back on the page before: it follows a moment after the name.
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument(),
    );
  };
  const login = ({ username }: { username: string }) => Promise.resolve({ username });

  it('hides the player’s round everywhere until they log in again', async () => {
    const user = open('/play/map-click', { auth: { ...asAnn, login } });
    await answer(user);
    await clickNext();
    await click(user, 'Settings');
    expect(strip()).toHaveTextContent('Waiting at question 2 of 2');

    await logOutFromHeader(user);
    await screen.findByRole('link', { name: 'Log in' });
    expect(strip()).not.toBeInTheDocument();
    cleanup();
    // Also after a reload, and when the server can't be reached then.
    open('/settings', { auth: { getSession: () => Promise.reject(new Error('down')) } });
    await act(async () => {});
    expect(strip()).not.toBeInTheDocument();
    cleanup();
    const again = open('/games/map-click', { auth: { login } });
    expect(await screen.findByRole('link', { name: 'Start the round' })).toBeInTheDocument();

    await logIn(again, 'Bo');
    expect(strip()).not.toBeInTheDocument();
    await logOutFromHeader(again, 'Bo');
    await logIn(again, 'Ann');
    await click(again, 'Settings');
    expect(strip()).toHaveTextContent('Waiting at question 2 of 2');
  });

  it('starts anew at the address of the round', async () => {
    const user = open('/play/map-click', { auth: asAnn });
    await answer(user);
    await clickNext();
    await click(user, 'Settings');
    await logOutFromHeader(user);
    await screen.findByRole('link', { name: 'Log in' });
    cleanup();
    open('/play/map-click');
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
  });

  it('leaves the round on screen for its start page, and keeps it for its player', async () => {
    const user = open('/play/map-click', { auth: { ...asAnn, login } });
    await answer(user);
    await clickNext();
    await logOutFromHeader(user);
    expect(await screen.findByRole('link', { name: 'Start the round' })).toBeInTheDocument();
    expect(strip()).not.toBeInTheDocument();
    await logIn(user, 'Ann');
    expect(await screen.findByText(/^Your round is waiting at/)).toHaveTextContent(
      'question 2 of 2',
    );
  });

  it('does the same with a map', async () => {
    const user = open('/play/fill-the-map', { auth: { ...asAnn, login } });
    await user.type(await screen.findByRole('textbox', { name: 'Type a country' }), 'alphaland');
    await logOutFromHeader(user);
    expect(await screen.findByRole('link', { name: 'Start the map' })).toBeInTheDocument();
    await click(user, 'Settings');
    expect(strip()).not.toBeInTheDocument();
    await logIn(user, 'Ann');
    expect(strip()).toHaveTextContent('Fill the map Waiting at 1 of');
  });

  it('keeps a round begun logged out', async () => {
    const user = open('/play/map-click', { auth: asAnn });
    await screen.findByRole('application', { name: 'World map' });
    await logOutFromHeader(user);
    await user.click(await screen.findByRole('link', { name: 'Start the round' }));
    await screen.findByRole('application', { name: 'World map' });
    await click(user, 'Settings');
    expect(strip()).toHaveTextContent('Waiting at question 1 of 2');
  });

  it('gives the round back after a login in another tab', async () => {
    const user = open('/play/map-click', { auth: asAnn });
    await answer(user);
    await clickNext();
    await logOutFromHeader(user);
    await screen.findByRole('link', { name: 'Start the round' });
    cleanup();
    // The other tab: the login is the browser's, the round this tab's.
    noteLoggedIn('Ann');
    open('/play/map-click', { auth: asAnn });
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
  });

  it('stays logged out when the session asked for at first answers late', async () => {
    const session = heldCall<{ username: string } | null>();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    open('/login', { auth: { getSession: session.call, login } });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    vi.useRealTimers();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Username'), 'Ann');
    await user.type(screen.getByLabelText('Password'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument(),
    );
    await logOutFromHeader(user);
    await screen.findByRole('link', { name: 'Log in' });
    await session.answer({ username: 'Ann' });
    expect(hasLoggedOut('Ann')).toBe(true);
  });

  it('leaves finished results on screen', async () => {
    const user = open('/play/map-click?region=europe', { auth: asAnn });
    await finish(user);
    await screen.findByText(/^Saved to/);
    await logOutFromHeader(user);
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.getByRole('heading', { name: /^Round complete/ })).toBeInTheDocument();
  });
});

describe('A login that ended in the middle (ADR 0029)', () => {
  const ended = () =>
    Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true }));
  const ownerIn = (key: string) =>
    (JSON.parse(sessionStorage.getItem(key)!) as { owner?: string }).owner;

  it('leaves a round finished after it to its player', async () => {
    const user = open('/play/map-click?region=europe', { auth: asAnn, rounds: { bests: ended } });
    await finish(user);
    // Another account couldn't save it, so it doesn't offer to register.
    expect(await screen.findByText(/to save this round/)).toHaveTextContent(
      'Log in again to save this round',
    );
    expect(ownerIn('geo-quiz.pendingRound')).toBe('Ann');
    expect(ownerIn('geo-quiz.shownResults')).toBe('Ann');
  });

  it('leaves a map finished after it to its player', async () => {
    const user = open('/play/fill-the-map?region=europe', { auth: asAnn, fill: { bests: ended } });
    await user.type(await screen.findByRole('textbox', { name: 'Type a country' }), 'alphaland');
    expect(await screen.findByText(/to save this map/)).toHaveTextContent(
      'Log in again to save this map.',
    );
    expect(ownerIn('geo-quiz.fillGame')).toBe('Ann');
    expect(ownerIn('geo-quiz.shownResults')).toBe('Ann');
  });
});

describe('Finished results (ADR 0052)', () => {
  it('shows them again on Back, without saving them twice', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    const user = open('/play/map-click?region=europe', { auth: asAnn, rounds: { save } });
    await finish(user);
    await screen.findByText(/^Saved to/);

    await click(user, 'Settings');
    await click(user, 'Back to your results');
    expect(screen.getByRole('heading', { name: /^Round complete: 1 of 1/ })).toBeInTheDocument();
    expect(screen.getByText(/^Saved to/)).toBeInTheDocument();

    await click(user, 'Settings');
    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByRole('heading', { name: /^Round complete: 1 of 1/ })).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
  });

  it('starts a new round when the game is opened anew', async () => {
    const user = open('/play/map-click?region=europe');
    await finish(user);
    cleanup();
    open({ pathname: '/play/map-click', search: '?region=europe', key: 'anew' });
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
  });

  it('never shows them to another player', async () => {
    const user = open('/play/map-click?region=europe', { auth: asAnn });
    await finish(user);
    await screen.findByText(/^Saved to/);
    cleanup();
    open('/play/map-click?region=europe', {
      auth: { getSession: () => Promise.resolve({ username: 'Bo' }) },
    });
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
  });

  it('keeps a round whose login ended for its player, also when shown again', async () => {
    const expired = () =>
      Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true }));
    const user = open('/play/map-click?region=europe', { auth: asAnn, rounds: { save: expired } });
    await finish(user);
    await screen.findByText(/no longer logged in/);
    await click(user, 'Settings');
    await click(user, 'Back to your results');
    await screen.findByText(/to save this round/);
    const kept = JSON.parse(sessionStorage.getItem('geo-quiz.pendingRound')!) as { owner?: string };
    expect(kept.owner).toBe('Ann');
  });

  it('neither shows nor saves them for someone else whose session answers late', async () => {
    const failing = () => Promise.reject(new ApiError('No.', { status: 500, reachedApi: true }));
    const user = open('/play/map-click?region=europe', { auth: asAnn, rounds: { save: failing } });
    await finish(user);
    await screen.findByRole('button', { name: 'Try again' });
    cleanup();

    let answer!: (user: { username: string }) => void;
    const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const save = vi.fn(fakeRoundsApi().save);
    open('/play/map-click?region=europe', {
      auth: { getSession: () => session },
      rounds: { save },
    });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    vi.useRealTimers();
    expect(await screen.findByRole('heading', { name: /^Round complete/ })).toBeInTheDocument();
    await act(async () => answer({ username: 'Bo' }));
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('forgets them once another round began', async () => {
    const user = open('/play/map-click?region=europe');
    await finish(user);
    await click(user, 'Settings');
    cleanup();
    open({ pathname: '/play/map-click', key: 'other' });
    await screen.findByText('Question 1 of 2');
    cleanup();
    open('/play/map-click?region=europe');
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
  });

  it('shows a finished map again, saved once', async () => {
    const save = vi.fn(fakeFillResultsApi().save);
    const user = open('/play/fill-the-map?region=europe', { auth: asAnn, fill: { save } });
    await user.type(await screen.findByRole('textbox', { name: 'Type a country' }), 'alphaland');
    const ended = { name: /^The whole map: 1 of 1/ };
    await screen.findByRole('heading', ended);
    await waitFor(() =>
      expect(document.querySelector('.fill-save')).not.toHaveTextContent('Saving'),
    );
    expect(screen.queryByRole('link', { name: 'Leave map' })).not.toBeInTheDocument();

    await click(user, 'Settings');
    await click(user, 'Back to your results');
    expect(screen.getByRole('heading', ended)).toBeInTheDocument();
    await act(async () => {});
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('The line above a heading (ADR 0052)', () => {
  it('leads to the page the player came from, as they left it', async () => {
    const user = open('/leaderboard/capital?region=europe');
    await screen.findByText('Nobody is here yet.');
    await user.click(screen.getByRole('radio', { name: 'Asia' }));
    await click(user, 'Settings');
    await click(user, 'Back to the leaderboard');
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
  });

  it('leads to the page above for a page opened directly, or from an unfinished round', async () => {
    const user = open('/play/map-click?region=europe');
    await screen.findByRole('application', { name: 'World map' });
    await click(user, 'Settings');
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
    cleanup();
    open({ pathname: '/leaderboard/capital', key: 'direct' });
    expect(screen.getByRole('link', { name: 'All leaderboards' })).toHaveAttribute(
      'href',
      '/leaderboard',
    );
  });

  it('goes up from a board to the first page, and from there to the atlas', async () => {
    const user = open('/leaderboard/capital');
    await click(user, 'All leaderboards');
    expect(await screen.findByRole('heading', { name: 'Leaderboards' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toBeInTheDocument();
  });

  it('survives a setting changed in the URL', async () => {
    const user = open('/privacy');
    await screen.findByRole('link', { name: 'Leaderboard' });
    await click(user, 'Leaderboard');
    expect(screen.getByRole('link', { name: 'Back to the privacy page' })).toBeInTheDocument();
    cleanup();

    const again = open('/play/map-click?region=europe');
    await finish(again);
    await again.click(
      within(document.querySelector<HTMLElement>('.results-actions')!).getByRole('link', {
        name: 'Leaderboard',
      }),
    );
    await again.click(await screen.findByRole('radio', { name: 'Asia' }));
    await click(again, 'Back to your results');
    expect(screen.getByRole('heading', { name: /^Round complete/ })).toBeInTheDocument();
  });
});

describe('A header button pressed again (ADR 0058)', () => {
  const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
  const settings = () => screen.getByRole('link', { name: 'Settings' });

  it('goes back to where the player was, page by page', async () => {
    const user = open('/privacy');
    await click(user, 'Settings');
    await click(user, 'Leaderboard');
    await heading('Leaderboards');
    const leaderboard = screen.getByRole('link', { name: 'Leaderboard' });
    expect(leaderboard).toHaveAccessibleDescription('Back to settings');
    await user.click(leaderboard);
    await heading('Settings');
    expect(settings()).toHaveAttribute('aria-current', 'page');
    expect(settings()).toHaveAccessibleDescription('Back to the privacy page');
    await user.click(settings());
    await heading('Privacy');
  });

  it('goes to the atlas, at its region, from a page opened directly', async () => {
    const user = open('/?region=europe');
    await click(user, 'Settings');
    cleanup();
    open({ pathname: '/settings', key: 'direct' });
    await user.click(settings());
    await heading('Paper Globe');
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
  });

  it('goes from a board to all of them first, then back out', async () => {
    const user = open('/settings');
    await screen.findByRole('link', { name: 'Leaderboard' });
    await click(user, 'Leaderboard');
    await heading('Leaderboards');
    // To a board, as from its card on the first page.
    await user.click(
      (await screen.findAllByRole('link')).find((link) =>
        link.getAttribute('href')?.startsWith('/leaderboard/'),
      )!,
    );
    await click(user, 'Leaderboard');
    await heading('Leaderboards');
    await click(user, 'Leaderboard');
    await heading('Settings');
  });

  it('takes the globe and the scores as one page', async () => {
    const user = open('/settings', { auth: asAnn });
    await screen.findByRole('link', { name: 'Discoveries' });
    await click(user, 'Discoveries');
    await heading('Discoveries');
    await click(user, 'Scores');
    expect(screen.getByRole('link', { name: 'Discoveries' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await click(user, 'Discoveries');
    await heading('Settings');
  });

  it('goes back to the round left for it, at the same question', async () => {
    const user = open('/play/map-click');
    await answer(user);
    await clickNext();
    await click(user, 'Settings');
    expect(settings()).toHaveAccessibleDescription('Back to your round');
    await user.click(settings());
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
  });

  it('goes back to finished results', async () => {
    const user = open('/play/map-click?region=europe');
    await finish(user);
    await click(user, 'Settings');
    await user.click(settings());
    expect(await screen.findByRole('heading', { name: /^Round complete/ })).toBeInTheDocument();
  });
});

describe('The region on the way home (ADR 0052)', () => {
  it('is remembered on pages without one, with the territories setting', async () => {
    const user = open('/?region=europe&territories=on');
    await click(user, 'Settings');
    expect(screen.getByRole('link', { name: 'Paper Globe' })).toHaveAttribute(
      'href',
      '/?region=europe&territories=on',
    );
    await click(user, 'Paper Globe');
    await user.click(screen.getByRole('radio', { name: /Whole world/ }));
    await click(user, 'Settings');
    expect(screen.getByRole('link', { name: 'Paper Globe' })).toHaveAttribute(
      'href',
      '/?territories=on',
    );
  });

  it('isn’t lost by looking at a board of the whole world', async () => {
    const user = open('/?region=europe');
    await screen.findByRole('link', { name: 'Leaderboard' });
    await click(user, 'Settings');
    cleanup();
    open({ pathname: '/leaderboard/capital', key: 'board' });
    expect(screen.getByRole('link', { name: 'Paper Globe' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });
});
