import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Country } from '../../data/types';
import { fixtureCountries } from '../../test/fixtures';
import { fakeClock } from '../../test/clock';
import { renderApp } from '../../test/renderApp';
import { addFound, HINT_MS, newFillGame, pauseClock, WAIT_MS } from './fillGame';
import { keepPlayingFill, waitingFill } from './keptGame';

const place = (id: string, name: string, region: string, isCountry = true): Country => ({
  ...fixtureCountries[0],
  id,
  iso2: id.slice(0, 2),
  name,
  region,
  isCountry,
});

// Alphaland and Betaland (with map shapes), Gamma that begins Gammaria, and a territory.
const countries: Country[] = [
  ...fixtureCountries,
  place('GAM', 'Gamma', 'Africa'),
  place('GMR', 'Gammaria', 'Africa'),
  place('DEL', 'Deltaland', 'Europe', false),
];
const loaders = { countries: () => Promise.resolve(countries) };

fakeClock(['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']);

async function startGame(path = '/play/fill-the-map') {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const view = renderApp(path, { loaders });
  const field = await screen.findByRole('textbox', { name: 'Type a country' });
  return { user, field, ...view };
}

const message = () => document.querySelector('.fill-message')!;
/** The count as the player sees it on a laptop: "1 of 4". */
const count = () => {
  const n = document.querySelector('.fill-count-n')!.textContent;
  const total = document.querySelector('.fill-count-of')!.textContent!.replace(/\D/g, '');
  return `${n} of ${total}`;
};
/** A closed region's flags, by name. */
const newest = (region: string) =>
  within(screen.getByRole('list', { name: `Newest in ${region}` }))
    .getAllByRole('img')
    .map((flag) => flag.getAttribute('alt'));
const endLinks = () => within(document.querySelector<HTMLElement>('.fill-end-actions')!);
const clock = () => document.querySelector('.fill-clock')!;

describe('Fill the map', () => {
  it('counts a country as soon as it is typed, and empties the field', async () => {
    const { user, field } = await startGame();
    expect(screen.getByRole('heading', { name: 'Fill the map' })).toBeInTheDocument();
    expect(count()).toBe('0 of 4');
    await user.type(field, 'alphaland');
    expect(field).toHaveValue('');
    expect(message()).toHaveTextContent('✓ Alphaland. 1 of 4.');
    expect(count()).toBe('1 of 4');
    expect(screen.getByRole('img', { name: 'Your map: 1 of 4 countries' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Found by region' })).toHaveTextContent(
      'Europe1 of /1',
    );
    expect(newest('Europe')).toEqual(['Alphaland']);
  });

  it('opens one region at a time to show all its flags, never by typing', async () => {
    const { user, field } = await startGame();
    const unknown = () => document.querySelectorAll('.fill-unknown');
    await user.type(field, 'gammaria');
    await user.type(field, 'betaland');
    expect(newest('Africa')).toEqual(['Betaland', 'Gammaria']);
    expect(unknown()).toHaveLength(0);

    const africa = screen.getByRole('button', { name: 'Africa' });
    await user.click(africa);
    expect(field).toHaveFocus();
    expect(africa).toHaveAttribute('aria-expanded', 'true');
    const flags = within(screen.getByRole('list', { name: 'Found in Africa' }));
    expect(flags.getAllByRole('img')).toHaveLength(2);
    expect(unknown()).toHaveLength(1);
    await user.type(field, 'alphaland');
    expect(africa).toHaveAttribute('aria-expanded', 'true');

    // Pointing at a flag names the country, and lifts it on the map.
    await user.hover(flags.getByRole('img', { name: 'Betaland' }));
    expect(document.querySelector('.fill-flag-name')).toHaveTextContent('Betaland');
    expect(document.querySelector('.fill-map__lifted')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Europe' }));
    expect(africa).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('list', { name: 'Found in Europe' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    expect(newest('Europe')).toEqual(['Alphaland']);
  });

  it('opens a region on a phone too, whose row is slim (ADR 0087)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { user, field } = await startGame();
    await user.type(field, 'betaland');
    expect(document.querySelector('.fill-flags--slim')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Africa' }));
    const flags = within(screen.getByRole('list', { name: 'Found in Africa' }));
    expect(flags.getByRole('img', { name: 'Betaland' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('opens a region by a mouse click on its flags, also when the click doesn’t say what with', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'betaland');
    const flag = screen.getByRole('img', { name: 'Betaland' });
    const africa = screen.getByRole('button', { name: 'Africa' });
    // Safari's click is a plain MouseEvent.
    const press = (pointerType: string) => {
      fireEvent.pointerDown(flag, { pointerType });
      act(() => void flag.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    };
    press('touch');
    expect(africa).toHaveAttribute('aria-expanded', 'false');
    press('mouse');
    expect(africa).toHaveAttribute('aria-expanded', 'true');
  });

  it('hides a flag’s name when newer flags take the flag’s place', async () => {
    const { user, field } = await startGame();
    const rects = vi.spyOn(Element.prototype, 'getClientRects');
    onTestFinished(() => rects.mockRestore());
    rects.mockReturnValue([new DOMRect()] as unknown as DOMRectList);
    await user.type(field, 'betaland');
    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('img', { name: 'Betaland' }) });
    expect(document.querySelector('.fill-flag-name')).toBeVisible();
    // As if left out by the phone's CSS.
    rects.mockReturnValue([] as unknown as DOMRectList);
    // No tap on the field, which would clear the name.
    await user.keyboard('gammaria');
    expect(newest('Africa')).toEqual(['Gammaria', 'Betaland']);
    expect(document.querySelector('.fill-flag-name')).not.toBeVisible();
  });

  it('says a country is found already, or a territory, and empties the field', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'Alphaland');
    await user.type(field, 'ALPHALAND');
    expect(message()).toHaveTextContent('You already have Alphaland');
    expect(field).toHaveValue('');
    await user.type(field, 'deltaland');
    expect(message()).toHaveTextContent('Deltaland is a territory');
    expect(count()).toBe('1 of 4');
  });

  it('waits on a name that begins another, for a pause or Enter', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'gamma');
    // A slow typist's next letter still comes in time.
    await act(() => vi.advanceTimersByTime(1500));
    expect(field).toHaveValue('gamma');
    expect(count()).toBe('0 of 4');
    await act(() => vi.advanceTimersByTime(WAIT_MS - 1500));
    expect(field).toHaveValue('');
    expect(message()).toHaveTextContent('✓ Gamma');

    await user.type(field, 'gammaria');
    expect(message()).toHaveTextContent('✓ Gammaria');
    // Gammaria found: "gamma" waits for nothing, and Enter counts at once anyway.
    await user.type(field, 'gam{Enter}');
    expect(field).toHaveValue('gam');
  });

  it('gives the spelling of a close name on Enter, for Tab and Enter to count', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'alfaland');
    expect(message()).toBeEmptyDOMElement();
    await user.clear(field);
    await user.type(field, 'bettalamd');
    await act(() => vi.advanceTimersByTime(HINT_MS));
    expect(message()).toHaveTextContent('Nearly right: press Enter for the spelling');
    expect(count()).toBe('0 of 4');
    await user.type(field, '{Enter}');
    expect(message()).toHaveTextContent('Close! It’s spelled Betaland. Press Tab, then Enter');
    expect(field).toHaveValue('bettalamd');
    expect(count()).toBe('0 of 4');
    await user.keyboard('{Tab}');
    expect(field).toHaveValue('Betaland');
    expect(field).toHaveFocus();
    await act(() => vi.advanceTimersByTime(WAIT_MS));
    expect(count()).toBe('0 of 4');
    await user.keyboard('{Enter}');
    expect(message()).toHaveTextContent('✓ Betaland');
    expect(field).toHaveValue('');
  });

  it('fills in the spelling when it is tapped', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'bettalamd{Enter}');
    await user.click(screen.getByRole('button', { name: 'Betaland' }));
    expect(field).toHaveValue('Betaland');
    expect(field).toHaveFocus();
  });

  it('keeps the focus in the field while the map is dragged or its buttons are used', async () => {
    const { user, field } = await startGame();
    await user.click(field);
    await user.click(screen.getByRole('img', { name: /Your map/ }));
    expect(field).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(field).toHaveFocus();
    await user.keyboard('alphaland');
    expect(count()).toBe('1 of 4');
    // "Give up" is a button like any other.
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    expect(screen.getByRole('button', { name: 'Keep going' })).toHaveFocus();
  });

  it('collects flags in a region game, and says nothing about the hidden countries', async () => {
    const { user, field } = await startGame('/play/fill-the-map?region=africa');
    const flags = screen.getByRole('list', { name: 'Countries found' });
    const hidden = () => document.querySelectorAll('.fill-unknown');
    expect(within(flags).queryAllByRole('img')).toHaveLength(0);
    expect(hidden()).toHaveLength(3);
    await user.type(field, 'gammaria');
    await user.type(field, 'betaland');
    // The newest first.
    const names = within(flags).getAllByRole('img');
    expect(names.map((flag) => flag.getAttribute('alt'))).toEqual(['Betaland', 'Gammaria']);
    expect(hidden()).toHaveLength(1);
    expect(document.querySelector('.fill-flags')).not.toHaveTextContent('Gamma');

    // Pointing at a flag names the country, and lifts it on the map.
    await user.hover(names[0]);
    expect(document.querySelector('.fill-flag-name')).toHaveTextContent('Betaland');
    expect(document.querySelector('.fill-map__pointed')).toHaveTextContent('Betaland');
    expect(document.querySelector('.fill-map__lifted')).toBeInTheDocument();
    await user.unhover(names[0]);
    expect(document.querySelector('.fill-flag-name')).not.toBeInTheDocument();
    expect(document.querySelector('.fill-map__lifted')).not.toBeInTheDocument();
    // A tap, until another place is tapped. The field keeps the focus.
    await user.pointer({ keys: '[TouchA]', target: names[1] });
    expect(document.querySelector('.fill-flag-name')).toHaveTextContent('Gammaria');
    expect(field).toHaveFocus();
    await user.pointer({ keys: '[TouchA]', target: message() });
    expect(document.querySelector('.fill-flag-name')).not.toBeInTheDocument();
  });

  it('plays the next map in the region picked at the end, with the same setting (ADR 0051)', async () => {
    const { user, field } = await startGame('/play/fill-the-map?map=hard');
    await user.type(field, 'alphaland');
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    expect(endLinks().getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=africa',
    );
    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(await screen.findByRole('textbox', { name: 'Type a country' })).toBeInTheDocument();
    expect(count()).toBe('0 of 3');
    expect(document.querySelector('.fill-area')).toHaveTextContent('Africa · Hard');
  });

  it('starts the clock at the first letter', async () => {
    const { user, field } = await startGame();
    await act(() => vi.advanceTimersByTime(5000));
    expect(clock()).toHaveTextContent('0:00');
    await user.type(field, 'b');
    await act(() => vi.advanceTimersByTime(3000));
    expect(clock()).toHaveTextContent('0:03');
  });

  it('asks once more before giving up, then lists the missed countries by region', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'alphaland');
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    expect(screen.getByText('Give up?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(screen.getByRole('textbox', { name: 'Type a country' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    // No longer waiting.
    expect(waitingFill(undefined)).toBeUndefined();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Game over: 1 of 4 in / })).toHaveFocus();
    expect(screen.getByRole('heading', { name: /3 missed/ })).toBeInTheDocument();
    for (const name of ['Betaland', 'Gamma', 'Gammaria']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: 'Betaland' }));
    expect(document.querySelector('.fill-map__name')).toHaveTextContent('Betaland');
    expect(endLinks().getByRole('link', { name: 'Leaderboard' })).toHaveAttribute(
      'href',
      '/leaderboard/fill-the-map',
    );
  });

  it('ends with the whole map', async () => {
    const { user, field } = await startGame('/play/fill-the-map?region=europe&map=hard');
    expect(screen.getByText('Europe · Hard')).toBeInTheDocument();
    await user.type(field, 'alphaland');
    expect(screen.getByRole('heading', { name: /^The whole map: 1 of 1 in / })).toBeInTheDocument();
    // To the board of the map just played (ADR 0054).
    expect(endLinks().getByRole('link', { name: 'Leaderboard' })).toHaveAttribute(
      'href',
      '/leaderboard/fill-the-map?region=europe&map=hard',
    );
  });

  it('keeps a game left, and goes on with it with the clock running at once', async () => {
    const { user, field, unmount } = await startGame();
    await user.type(field, 'alphaland');
    await act(() => vi.advanceTimersByTime(10_000));
    unmount();
    expect(waitingFill(undefined)?.found.map((f) => f.id)).toEqual(['AAA']);

    // Time away doesn't count.
    await act(() => vi.advanceTimersByTime(60_000));
    await startGame();
    expect(count()).toBe('1 of 4');
    expect(clock()).toHaveTextContent('0:10');
    await act(() => vi.advanceTimersByTime(2000));
    expect(clock()).toHaveTextContent('0:12');
  });

  it('leaves out the time on another site when the browser shows the page again', async () => {
    const { user, field } = await startGame();
    await user.type(field, 'alphaland');
    await act(() => vi.advanceTimersByTime(10_000));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    vi.setSystemTime(Date.now() + 600_000);
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    expect(clock()).toHaveTextContent(/^0:10$/);
    await act(() => vi.advanceTimersByTime(2000));
    expect(clock()).toHaveTextContent(/^0:12$/);
  });

  it('starts anew when the area changed size since the map was left', async () => {
    const now = Date.now();
    const game = addFound(newFillGame({ region: null, hard: false }, 5), 'AAA', now, now);
    keepPlayingFill(pauseClock(game, now));
    await startGame();
    expect(count()).toBe('0 of 4');
  });

  describe('a map Ann left', () => {
    beforeEach(() => {
      const now = Date.now();
      const game = addFound(newFillGame({ region: null, hard: false }, 4), 'AAA', now, now);
      keepPlayingFill(pauseClock(game, now), 'Ann');
    });
    const kept = () => JSON.parse(sessionStorage.getItem('geo-quiz.fillGame')!);

    it('goes on, and stays Ann’s, when it can’t be known who plays', async () => {
      const { user, field } = await startGame();
      expect(count()).toBe('1 of 4');
      await user.type(field, 'betaland');
      expect(kept()).toMatchObject({
        owner: 'Ann',
        game: { found: [{ id: 'AAA' }, { id: 'BBB' }] },
      });
    });

    it('gives way to a new map when the session answers late, with someone else', async () => {
      let answer!: (user: { username: string }) => void;
      const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderApp('/play/fill-the-map', { loaders, auth: { getSession: () => session } });
      await screen.findByText('Loading the map…');
      await act(() => vi.advanceTimersByTime(5000));
      await screen.findByRole('textbox', { name: 'Type a country' });
      expect(count()).toBe('1 of 4');
      await act(async () => answer({ username: 'Bob' }));
      expect(count()).toBe('0 of 4');
      await user.type(screen.getByRole('textbox', { name: 'Type a country' }), 'betaland');
      expect(kept()).toMatchObject({ owner: 'Bob', game: { found: [{ id: 'BBB' }] } });
    });
  });
});
