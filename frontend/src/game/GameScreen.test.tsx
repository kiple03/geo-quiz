import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate, type InitialEntry } from 'react-router';
import { GameDataProvider } from '../data/GameDataProvider';
import { fixtureCountries, fixtureLoaders } from '../test/fixtures';
import { ApiError, unreachable } from '../data/api';
import type { RoundsApi } from '../data/rounds';
import { type RoundResult } from './engine/types';
import GameScreen from './GameScreen';

import { AuthProvider } from '../auth/AuthProvider';
import { fakeAuthApi, fakeRoundsApi } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

// The fixture has two countries (Alphaland = AAA, Betaland = BBB) and neutral land
// (NEU), so a round has two questions in random order.
const idByName = new Map(fixtureCountries.map((c) => [c.name, c.id]));

function shape(id: string): Element {
  const el = document.querySelector(`[data-id="${id}"]`);
  if (!el) throw new Error(`no shape ${id}`);
  return el;
}

/** The map prompt, "Find Alphaland": the verb and the name are elements of their own. */
function prompt(): Element {
  const el = document.querySelector('.map-click-prompt');
  if (!el) throw new Error('no prompt');
  return el;
}

/** The id of the country the prompt asks for, and the id of the other one. */
function currentTargets() {
  const name = prompt().querySelector('strong')?.textContent ?? '';
  const target = idByName.get(name);
  if (!target) throw new Error(`unexpected prompt: ${name}`);
  return { target, other: target === 'AAA' ? 'BBB' : 'AAA' };
}

/**
 * Clicks "Next question" (or "See results") without moving focus, like a mouse click in
 * Safari: every answer waits for it.
 */
const clickNext = () =>
  act(() => screen.getByRole('button', { name: /^(Next question|See results)$/ }).click());
/** Waits a long while, e.g. to show nothing moves on by itself. */
const waitLong = () => act(() => vi.advanceTimersByTime(5000));

/**
 * Fake timers that move only when a test or Testing Library moves them (issue #13: with
 * `shouldAdvanceTime` the clock also followed real time, so a slow moment could fire a
 * timer mid-test). Testing Library moves fake timers itself in findBy*, waitFor and
 * after each event, but only when it sees Jest's: this shim lets it see Vitest's.
 */
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function startGame(
  path: InitialEntry = '/play/map-click',
  options?: Parameters<typeof renderApp>[1],
) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderApp(path, options);
  const map = await screen.findByRole('application', { name: 'World map' });
  // The data resolves outside act(), so React can show the map before RoundView's
  // effect has moved focus to it. Wait for that too, or keys typed next go to <body>.
  await waitFor(() => expect(map).toHaveFocus());
  return user;
}

describe('Map-click game', () => {
  it('plays a full round: right, wrong, results, play again', async () => {
    const user = await startGame();

    // Question 1: click the right country; the game moves on by itself.
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    const first = currentTargets();
    await user.click(shape(first.target));
    expect(screen.getByRole('status')).toHaveTextContent(/^✓ Right, that’s /);
    expect(shape(first.target)).toHaveClass('world-map__shape--correct');
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 1');

    // While feedback is shown, the map ignores clicks.
    await user.click(shape(first.other));
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 1');

    await clickNext();
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();

    // The first country stays marked as answered correctly.
    expect(shape(first.target)).toHaveClass('world-map__shape--past-correct');

    // Question 2: click the wrong country; the game waits for "See results".
    const second = currentTargets();
    expect(second.target).toBe(first.other);
    await user.click(shape(second.other));
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);
    expect(shape(second.other)).toHaveClass('world-map__shape--wrong');
    expect(shape(second.target)).toHaveClass('world-map__shape--reveal');

    await waitLong();
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);

    // Results.
    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByRole('heading', { name: /^Round complete/ })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /^Round complete: 1 of 2 right in / }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    // Play again starts a fresh round.
    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 0');
  });

  it('plays the next round in the region picked on the results (ADR 0051)', async () => {
    const user = await startGame();
    for (const next of ['Next question', 'See results']) {
      await user.click(shape(currentTargets().target));
      await user.click(screen.getByRole('button', { name: next }));
    }
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find the country · Africa',
    );
  });

  it('keeps a missed country marked for the rest of the round', async () => {
    const user = await startGame();

    const first = currentTargets();
    await user.click(shape(first.other));
    expect(document.querySelector(`[data-ring-for="${first.target}"]`)).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Next question' }));

    // While the feedback is shown, the right answer was circled; now it is not.
    expect(document.querySelector('[data-ring-for]')).toBeNull();

    // The missed country is marked; the wrongly clicked one is back to normal.
    expect(shape(first.target)).toHaveClass('world-map__shape--past-wrong');
    expect(shape(first.other)).not.toHaveClass('world-map__shape--wrong');
  });

  it('says how far off a miss was and which way, and marks it on the map', async () => {
    const user = await startGame();
    const { target, other } = currentTargets();
    await user.click(shape(other));

    // jsdom can't tell where in a shape a click landed, so the answer is placed at the
    // clicked country's middle: 25°E or 5°E, 5°N. The other square's nearest edge is
    // 15° of longitude away, about 1 660 km.
    const way = target === 'AAA' ? 'west' : 'east';
    const name = (id: string) => fixtureCountries.find((c) => c.id === id)!.name;
    expect(screen.getByRole('status')).toHaveTextContent(
      new RegExp(`^✗ That’s ${name(other)}\\. ${name(target)} is 1\\s6\\d\\d km to the ${way}\\.$`),
    );
    const mark = document.querySelector('.world-map__answer--wrong')!;
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(mark.querySelector('.world-map__miss-label')).toHaveTextContent(/^1\s6\d\d km off$/);

    // The mark is for this answer only.
    await user.click(screen.getByRole('button', { name: 'Next question' }));
    expect(document.querySelector('.world-map__answer')).toBeNull();
  });

  it('pins a right answer, and says it in words', async () => {
    const user = await startGame();
    const { target } = currentTargets();
    await user.click(shape(target));
    expect(screen.getByRole('status')).toHaveTextContent(
      `✓ Right, that’s ${fixtureCountries.find((c) => c.id === target)!.name}.`,
    );
    expect(document.querySelector('.world-map__answer--right .world-map__pin')).not.toBeNull();
    expect(document.querySelector('.world-map__miss')).toBeNull();
  });

  it('puts the round in a card with a decorative globe, the score in text', async () => {
    await startGame();
    const card = document.querySelector('.round-card')!;
    expect(card.querySelector('.corner-globe')).toHaveAttribute('aria-hidden', 'true');
    // The scale bar shows the score; screen readers get it as text.
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 0');
  });

  it('waits for "Next" after a right answer too, so the map can be studied', async () => {
    const user = await startGame();

    await user.click(shape(currentTargets().target));
    await waitLong();
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^✓ Right, that’s /);

    await user.click(screen.getByRole('button', { name: 'Next question' }));
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
  });

  it('moves on by itself a second after a right answer with speedrun on, never after a wrong one', async () => {
    localStorage.setItem('geoquiz.speedrun', 'on');
    const user = await startGame();

    await user.click(shape(currentTargets().target));
    await act(() => vi.advanceTimersByTime(900));
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTime(200));
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();

    await user.click(shape(currentTargets().other));
    await waitLong();
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);
    expect(screen.getByRole('button', { name: 'See results' })).toBeInTheDocument();
  });

  it('keeps the zoom while the answer shows, and zooms part of the way out for the next question', async () => {
    const user = await startGame();
    const zoomLevel = () =>
      document.querySelector('.world-map__svg > g')?.getAttribute('transform') ?? '';

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomLevel()).toMatch(/scale\(2\)$/);

    // A miss reveals the answer; at 2× around the middle both fixture countries are
    // already in view, so the zoom stays as the player set it.
    await user.click(shape(currentTargets().other));
    expect(zoomLevel()).toMatch(/scale\(2\)$/);
    await user.click(screen.getByRole('button', { name: 'Next question' }));
    expect(zoomLevel()).toMatch(/scale\(1\.5\)$/);
  });

  it('can be played with the keyboard only, with focus back on the map each question', async () => {
    const user = await startGame();
    const map = screen.getByRole('application', { name: 'World map' });
    // Focus starts on the map, so the arrow keys work right away.
    expect(map).toHaveFocus();

    // In the fixture, Alphaland (AAA) is left of Betaland (BBB). The first arrow press
    // starts on Alphaland, the country nearest the middle of the map.
    const answerByKeyboard = async (target: string) => {
      await user.keyboard(target === 'AAA' ? '{ArrowLeft}' : '{ArrowRight}');
      await user.keyboard('{Enter}');
    };

    await user.keyboard('{ArrowRight}');
    await answerByKeyboard(currentTargets().target);
    expect(screen.getByRole('status')).toHaveTextContent(/^✓ Right, that’s /);

    // Enter on the focused "Next" removes it; focus goes back to the map.
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('application', { name: 'World map' })).toHaveFocus();

    await answerByKeyboard(currentTargets().target);
    await clickNext();
    expect(
      screen.getByRole('heading', { name: /^Round complete: 2 of 2 right in / }),
    ).toBeInTheDocument();
  });

  it('keeps the feedback after a wrong answer when Enter is held down', async () => {
    const user = await startGame();
    const { other } = currentTargets();
    // The first arrow press lands on Alphaland (AAA); one more step right is Betaland.
    await user.keyboard(other === 'AAA' ? '{ArrowRight}' : '{ArrowRight}{ArrowRight}');
    // Held long enough to auto-repeat, then released. The repeats must not reach the
    // "Next question" button that gets focus after the answer.
    await user.keyboard('{Enter>4/}');
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
  });

  it('brings the top of the round back into view for the next question', async () => {
    // Where a round can't fit (very large text), reaching "Next" scrolls the page; the
    // next question's prompt must not stay above the screen. jsdom has no scrollIntoView: stand one in.
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      const user = await startGame();
      scrolled.length = 0;
      await user.click(shape(currentTargets().target));
      await clickNext();
      expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
      expect(scrolled.map((el) => el.className)).toContain('round-scale');
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it('moves focus to "Next question" without the browser scrolling to it', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      const user = await startGame();
      await user.click(shape(currentTargets().target));
      const next = screen.getByRole('button', { name: 'Next question' });
      expect(next).toHaveFocus();
      const calls = focus.mock.calls.filter((_, i) => focus.mock.contexts[i] === next);
      expect(calls).toEqual([[{ preventScroll: true }]]);
    } finally {
      focus.mockRestore();
    }
  });

  it('leaves focus alone if the player moved it out of the round', async () => {
    const user = await startGame();
    await user.click(shape(currentTargets().target));
    screen.getByRole('link', { name: 'Paper Globe' }).focus();
    await clickNext();
    expect(screen.getByRole('link', { name: 'Paper Globe' })).toHaveFocus();
  });

  it('ignores clicks on neutral land', async () => {
    const user = await startGame();

    await user.click(shape('NEU'));
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.queryByRole('button', { name: 'Next question' })).not.toBeInTheDocument();
  });

  it('goes to the results by itself after a correct last answer, then back to the menu', async () => {
    const user = await startGame();

    for (let i = 0; i < 2; i++) {
      await user.click(shape(currentTargets().target));
      await clickNext();
    }
    expect(
      screen.getByRole('heading', { name: /^Round complete: 2 of 2 right in / }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Back to the atlas' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
  });
});

// The fixture's Alphaland (AAA) is in Europe, Betaland (BBB) in Africa (ADR 0006).
describe('Map game, answered by typing (ADR 0023)', () => {
  async function startTyping(path = '/play/map-click?answer=type') {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp(path);
    const field = await screen.findByRole('textbox', { name: 'Name of the marked country' });
    await waitFor(() => expect(field).toHaveFocus());
    return { user, field };
  }
  /** The country the map marks, and the other one. */
  function marked() {
    const asked = document.querySelector('.world-map__shape--asked');
    const target = asked?.getAttribute('data-id');
    if (!target) throw new Error('no marked country');
    return { target, other: target === 'AAA' ? 'BBB' : 'AAA' };
  }
  const nameOf = (id: string) => fixtureCountries.find((c) => c.id === id)!.name;

  it('marks a country to name, without giving its name or flag away', async () => {
    const { user } = await startTyping();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find the country · typing',
    );
    expect(prompt()).toHaveTextContent('Name the marked country');
    const { target } = marked();
    expect(document.querySelector(`[data-ring-for="${target}"]`)).toBeInTheDocument();
    expect(screen.queryByText(nameOf(target))).not.toBeInTheDocument();
    expect(document.querySelector('.game-screen img')).not.toBeInTheDocument();
    // The map can't be answered by clicking.
    await user.click(shape(target));
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('plays a round: a right name, then the other country’s', async () => {
    const { user, field } = await startTyping();
    const first = marked();
    await user.type(field, `${nameOf(first.target).toUpperCase()}{Enter}`);
    expect(screen.getByRole('status')).toHaveTextContent(
      `✓ Right, that’s ${nameOf(first.target)}.`,
    );
    expect(shape(first.target)).toHaveClass('world-map__shape--correct');
    await clickNext();

    const second = marked();
    const secondField = screen.getByRole('textbox', { name: 'Name of the marked country' });
    await waitFor(() => expect(secondField).toHaveFocus());
    await user.type(secondField, `${nameOf(second.other)}{Enter}`);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(
      `✗ That’s ${nameOf(second.target)}; ${nameOf(second.other)} is`,
    );
    expect(status).toHaveTextContent(/km away\.$/);
    expect(shape(second.other)).toHaveClass('world-map__shape--wrong');
    expect(shape(second.target)).toHaveClass('world-map__shape--reveal');
    expect(document.querySelector('.typed-answer-fix')).toHaveTextContent(
      `✓ ${nameOf(second.target)}`,
    );
  });

  it('shows the answer for a name that is no country', async () => {
    const { user, field } = await startTyping();
    const { target } = marked();
    await user.type(field, 'Atlantis{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(`✗ That’s ${nameOf(target)}.`);
    expect(shape(target)).toHaveClass('world-map__shape--reveal');
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  });
});

describe('Map-click game in a region', () => {
  const zoomLevel = () => {
    const transform = document.querySelector('.world-map__svg > g')?.getAttribute('transform');
    return Number(/scale\(([^)]+)\)/.exec(transform ?? '')?.[1]);
  };

  it('asks only about the region, with the rest of the world neutral', async () => {
    const user = await startGame('/play/map-click?region=europe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find the country · Europe',
    );
    expect(screen.getByText('Question 1 of 1')).toBeInTheDocument();
    expect(prompt()).toHaveTextContent('Find Alphaland');

    // The map starts zoomed in on Europe.
    expect(zoomLevel()).toBeGreaterThan(1);

    // Betaland is neutral land now: not clickable, and the keyboard cursor skips it.
    expect(shape('BBB')).toHaveClass('world-map__shape--neutral');
    await user.click(shape('BBB'));
    expect(screen.getByRole('status')).toHaveTextContent('');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.querySelector('[data-cursor-for]')).toHaveAttribute('data-cursor-for', 'AAA');

    await user.keyboard('{Enter}');
    await clickNext();
    expect(
      screen.getByRole('heading', { name: /^Round complete: 1 of 1 right in / }),
    ).toBeInTheDocument();

    // Back to the menu keeps the region chosen.
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('plays the whole world when the region in the URL is unknown', async () => {
    await startGame('/play/map-click?region=atlantis');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Find the country$/);
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(zoomLevel()).toBe(1);
  });

  it('starts a new round when the settings change while the game screen stays open', async () => {
    // Changes only the search params, e.g. a future settings control. Rendered without
    // AppShell, whose error boundary remounts the page on every navigation: here
    // GameScreen stays mounted, so only the round key can restart the round.
    function ToEurope() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate('/play/map-click?region=europe')}>
          To Europe
        </button>
      );
    }
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <GameDataProvider loaders={fixtureLoaders}>
        <AuthProvider api={fakeAuthApi()}>
          <MemoryRouter initialEntries={['/play/map-click?region=africa']}>
            <Routes>
              <Route path="/play/:modeId" element={<GameScreen />} />
            </Routes>
            <ToEurope />
          </MemoryRouter>
        </AuthProvider>
      </GameDataProvider>,
    );
    await screen.findByRole('application', { name: 'World map' });
    const heading = screen.getByRole('heading', { level: 1 });
    expect(prompt()).toHaveTextContent('Find Betaland');

    await user.click(screen.getByRole('button', { name: 'To Europe' }));
    // The same screen (not remounted), with a fresh round for the new region.
    expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
    expect(heading).toHaveTextContent('Find the country · Europe');
    expect(prompt()).toHaveTextContent('Find Alphaland');
  });

  it('starts a new round when the region in the URL changes', async () => {
    const user = await startGame('/play/map-click?region=africa');
    expect(prompt()).toHaveTextContent('Find Betaland');
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    await user.click(screen.getByRole('link', { name: 'Start the round' }));
    expect(prompt()).toHaveTextContent('Find Alphaland');
    expect(screen.getByText('Question 1 of 1')).toBeInTheDocument();
  });
});

describe('Leaving a round and coming back (ADR 0029)', () => {
  const asAnn = { getSession: () => Promise.resolve({ username: 'Ann' }) };
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const waitingNote = () => document.querySelector('.start-waiting');
  const kept = () =>
    JSON.parse(sessionStorage.getItem('geo-quiz.pendingRound') ?? 'null') as {
      roundId: string;
      leftAt?: number;
    } | null;
  const keptRoundId = () => kept()?.roundId;
  const zoomLevel = () =>
    document.querySelector('.world-map__svg > g')?.getAttribute('transform') ?? '';

  it('goes on with the same question from the start screen, the time away left out', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    const user = await startGame('/play/map-click', { auth: asAnn, rounds: { save } });
    const first = currentTargets();
    await wait(1000);
    await user.click(shape(first.target));
    await clickNext();
    const second = currentTargets();

    // Two seconds on the second question, then a minute on the settings page.
    await wait(2000);
    await user.click(screen.getByRole('link', { name: 'Settings' }));
    await wait(60_000);
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    expect(waitingNote()).toHaveTextContent('Your round is waiting at question 2 of 2, 1 right.');
    expect(screen.queryByRole('link', { name: 'Start the round' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go on with the round' }));

    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
    expect(currentTargets().target).toBe(second.target);
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 1');
    await wait(1000);
    await user.click(shape(second.target));
    await clickNext();
    await screen.findByRole('heading', { name: /^Round complete: 2 of 2 right/ });

    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [[, result]] = save.mock.calls;
    // 1 s, then 2 s + 1 s: the minute away doesn't count.
    expect(result.durationMs).toBeGreaterThanOrEqual(4000);
    expect(result.durationMs).toBeLessThan(5000);
  });

  it('goes on after a reload, with the answer that showed', async () => {
    const user = await startGame('/play/map-click');
    const first = currentTargets();
    await user.click(shape(first.other));
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);

    cleanup();
    await startGame('/play/map-click');
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(currentTargets().target).toBe(first.target);
    expect(screen.getByRole('status')).toHaveTextContent(/^✗ That’s /);
    expect(shape(first.other)).toHaveClass('world-map__shape--wrong');
    await clickNext();
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
  });

  it('goes on under a new id, so a duplicated tab never finishes it under the same', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    await startGame('/play/map-click?region=europe', { auth: asAnn, rounds: { save } });
    const firstId = keptRoundId();
    cleanup();
    const user = await startGame('/play/map-click?region=europe', {
      auth: asAnn,
      rounds: { save },
    });
    await waitFor(() => expect(keptRoundId()).not.toBe(firstId));
    await user.click(shape('AAA'));
    await clickNext();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).not.toBe(firstId);
    cleanup();
    // Finished and saved: opening the game again starts a new round.
    const anew = { pathname: '/play/map-click', search: '?region=europe', key: 'anew' };
    await startGame(anew, { auth: asAnn, rounds: { save } });
    expect(screen.getByText('Question 1 of 1')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toHaveTextContent('');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("starts the map on the round's area when the player comes back", async () => {
    const user = await startGame();
    await user.click(shape(currentTargets().target));
    await clickNext();
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomLevel()).toMatch(/scale\(2\)$/);

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    await user.click(screen.getByRole('link', { name: 'Go on with the round' }));
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
    expect(zoomLevel()).toMatch(/scale\(1\)$/);
  });

  it("waits for the session before giving a known player's round back", async () => {
    const user = await startGame('/play/map-click', { auth: asAnn });
    await user.click(shape(currentTargets().target));
    await clickNext();
    cleanup();

    // Bob in this tab now; his session answers only after the game data.
    let answer: (user: { username: string }) => void = () => {};
    const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
    renderApp('/play/map-click', { auth: { getSession: () => session } });
    expect(await screen.findByText('Loading the game…')).toBeInTheDocument();
    await wait(1000);
    expect(screen.queryByText(/^Question/)).not.toBeInTheDocument();
    await act(async () => answer({ username: 'Bob' }));
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
  });

  // The hosted site holds requests while its backend is down (ADR 0033).
  it('gives the round back after 5 seconds without an answer about the session', async () => {
    const user = await startGame('/play/map-click', { auth: asAnn });
    await user.click(shape(currentTargets().target));
    await clickNext();
    cleanup();

    let answer: (user: { username: string }) => void = () => {};
    const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
    renderApp('/play/map-click', { auth: { getSession: () => session } });
    expect(await screen.findByText('Loading the game…')).toBeInTheDocument();
    await wait(5000);
    expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
    // A late answer still counts, and the round goes on.
    await act(async () => answer({ username: 'Ann' }));
    expect(await screen.findByRole('button', { name: 'Ann, account menu' })).toBeInTheDocument();
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
  });

  it.each(['before', 'after'])(
    "never gives a known player's round to someone else whose session answers late, %s its end",
    async (when) => {
      let user = await startGame('/play/map-click', { auth: asAnn });
      await user.click(shape(currentTargets().target));
      await clickNext();
      cleanup();

      let answer: (user: { username: string }) => void = () => {};
      const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
      const save = vi.fn(fakeRoundsApi().save);
      renderApp('/play/map-click', { auth: { getSession: () => session }, rounds: { save } });
      user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await screen.findByText('Loading the game…');
      await wait(5000);
      expect(await screen.findByText('Question 2 of 2')).toBeInTheDocument();
      if (when === 'after') {
        await user.click(shape(currentTargets().target));
        await clickNext();
        await screen.findByRole('heading', { name: /^Round complete/ });
      }
      await act(async () => answer({ username: 'Bob' }));

      expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
      expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 0');
      expect(save).not.toHaveBeenCalled();
      expect(kept()).toMatchObject({ owner: 'Bob' });
    },
  );

  it('starts a new round when a kept answer names a country no longer in the data', async () => {
    const user = await startGame('/play/map-click');
    await user.click(shape(currentTargets().other));
    await clickNext();
    cleanup();
    const stored = JSON.parse(sessionStorage.getItem('geo-quiz.pendingRound') ?? '{}');
    stored.state.answers[0].answer = 'ZZZ';
    sessionStorage.setItem('geo-quiz.pendingRound', JSON.stringify(stored));

    await startGame('/play/map-click');
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 0');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it("offers a known player's round on the start screen only once the session is known", async () => {
    await startGame('/play/map-click', { auth: asAnn });
    cleanup();

    let answer: (user: { username: string }) => void = () => {};
    const session = new Promise<{ username: string }>((resolve) => (answer = resolve));
    renderApp('/games/map-click', { auth: { getSession: () => session } });
    expect(await screen.findByRole('link', { name: 'Start the round' })).toBeInTheDocument();
    expect(waitingNote()).toBeNull();
    await act(async () => answer({ username: 'Ann' }));
    expect(await screen.findByRole('link', { name: 'Go on with the round' })).toBeInTheDocument();
    expect(waitingNote()).toHaveTextContent('Your round is waiting at question 1 of 2, 0 right.');
  });

  it('notes the time when the tab is hidden, and takes it back when shown', async () => {
    await startGame('/play/map-click');
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(kept()?.leftAt).toEqual(expect.any(Number));
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(kept()?.leftAt).toBeUndefined();
    visibility.mockRestore();
  });

  it('keeps the round when "Start a new round" opens in another tab', async () => {
    const user = await startGame('/play/map-click');
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    const id = keptRoundId();
    await user.keyboard('{Control>}');
    await user.click(screen.getByRole('link', { name: 'Start a new round' }));
    await user.keyboard('{/Control}');
    expect(keptRoundId()).toBe(id);
  });

  it('pins a round answered by typing too', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp('/play/map-click?region=europe&answer=type');
    await screen.findByRole('textbox', { name: 'Name of the marked country' });
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    const tile = screen.getByRole('link', { name: /find the country/i });
    expect(tile).toHaveTextContent('Your round is waiting at Question 1 of 1');
    expect(tile).toHaveAttribute('href', '/games/map-click?region=europe&answer=type');
  });

  it('pins the round to its tile while the home page shows its region', async () => {
    const user = await startGame('/play/map-click?region=europe');
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    expect(screen.getByRole('link', { name: /find the country/i })).toHaveTextContent(
      'Your round is waiting at Question 1 of 1',
    );
    expect(screen.getByRole('link', { name: /capitals/i })).not.toHaveTextContent(/waiting/);
    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    expect(screen.getByRole('link', { name: /find the country/i })).not.toHaveTextContent(
      /waiting/,
    );
  });

  it('says another game drops it, and starts a new round when asked', async () => {
    const user = await startGame('/play/map-click');
    await user.click(shape(currentTargets().target));
    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    await user.click(screen.getByRole('link', { name: /capitals/i }));
    expect(
      screen.getByText(
        'Starting drops your waiting round: Find the country · Whole world, question 1.',
      ),
    ).toBeInTheDocument();
    expect(waitingNote()).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Back to the atlas' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    await user.click(screen.getByRole('link', { name: 'Start a new round' }));
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText(/^Score:/)).toHaveTextContent('Score: 0');
    expect(screen.queryByRole('button', { name: 'Next question' })).not.toBeInTheDocument();
  });
});

describe('Saving rounds (ADR 0012)', () => {
  /** Answers every question right and waits for the results. */
  async function finishRound(user: ReturnType<typeof userEvent.setup>) {
    for (let i = 0; i < 2; i++) {
      await user.click(shape(currentTargets().target));
      await clickNext();
    }
    await screen.findByRole('heading', { name: /^Round complete/ });
  }

  it('saves each round of a logged-in player once, under one id per round', async () => {
    const fake = fakeRoundsApi();
    let reachable = false;
    const save = vi.fn((id: string, result: RoundResult) =>
      reachable ? fake.save(id, result) : Promise.reject(unreachable(0)),
    );
    const user = await startGame('/play/map-click?region=europe&region=africa', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      rounds: { save },
    });

    await finishRound(user);
    // The note never takes focus from "Play again".
    expect(screen.getByRole('button', { name: 'Play again' })).toHaveFocus();
    reachable = true;
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/^Saved to/)).toHaveTextContent('Saved to your scores.');
    // The retry used the round's id again, so the server can't store it twice.
    const [[firstId, firstResult], [retryId]] = save.mock.calls;
    expect(retryId).toBe(firstId);
    expect(firstResult).toMatchObject({
      score: 2,
      total: 2,
      config: { modeId: 'map-click', regions: ['Africa', 'Europe'] },
    });

    await user.click(screen.getByRole('button', { name: 'Play again' }));
    await finishRound(user);
    await screen.findByText(/^Saved to/);
    expect(save).toHaveBeenCalledTimes(3);
    expect(save.mock.calls[2][0]).not.toBe(firstId);
  });

  /** Fills in the login or register form the player is on and sends it. */
  async function submitCredentials(user: ReturnType<typeof userEvent.setup>, button: string) {
    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: button }));
  }

  it.each([
    ['Log in', 'Log in'],
    ['register', 'Register'],
  ])(
    'saves a logged-out player’s round after they %s from its results screen',
    async (link, button) => {
      const save = vi.fn(fakeRoundsApi().save);
      const user = await startGame('/play/map-click?region=europe&region=africa', {
        rounds: { save },
      });
      await finishRound(user);
      const results = screen.getByRole('region', { name: /^Round complete/ });
      const answers = within(results).getByRole('list').textContent;

      expect(results).toHaveTextContent(
        'Log in or register to save this round and put the countries you got right on your globe.',
      );
      await user.click(within(results).getByRole('link', { name: link }));
      await submitCredentials(user, button);

      // Back on the same results, which are saved now.
      expect(await screen.findByText(/^Saved to/)).toHaveTextContent('Saved to your scores.');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        /Europe, Africa|Africa, Europe/,
      );
      expect(
        screen.getByRole('heading', { name: /^Round complete: 2 of 2 right in / }),
      ).toBeInTheDocument();
      const shown = screen.getByRole('region', { name: /^Round complete/ });
      expect(within(shown).getByRole('list').textContent).toBe(answers);
      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.calls[0][1]).toMatchObject({
        score: 2,
        config: { modeId: 'map-click', regions: ['Africa', 'Europe'] },
      });

      // "Play again" starts a new round, which is saved under a new id.
      await user.click(screen.getByRole('button', { name: 'Play again' }));
      expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
      await finishRound(user);
      await screen.findByText(/^Saved to/);
      expect(save).toHaveBeenCalledTimes(2);
      expect(save.mock.calls[1][0]).not.toBe(save.mock.calls[0][0]);
    },
  );

  it('saves the round after logging in again when the session ended (401)', async () => {
    const fake = fakeRoundsApi();
    const save = vi
      .fn<typeof fake.save>()
      .mockRejectedValueOnce(new ApiError('expired', { status: 401, reachedApi: true }))
      .mockImplementation(fake.save);
    const user = await startGame('/play/map-click', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      rounds: { save },
    });
    await finishRound(user);

    const results = screen.getByRole('region', { name: /^Round complete/ });
    await within(results).findByText(/no longer logged in/);
    await user.click(within(results).getByRole('link', { name: 'Log in' }));
    await submitCredentials(user, 'Log in');

    expect(await screen.findByText(/^Saved to/)).toHaveTextContent('Saved to your scores.');
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0]).toBe(save.mock.calls[0][0]);
  });

  it('saves the round after logging in from the header on its results screen', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    const user = await startGame('/play/map-click?region=europe&region=africa', {
      rounds: { save },
    });
    await finishRound(user);
    await screen.findByText(/to save this round/);

    const header = screen.getByRole('navigation', { name: 'Account' });
    await user.click(within(header).getByRole('link', { name: 'Log in' }));
    await submitCredentials(user, 'Log in');

    expect(await screen.findByText(/^Saved to/)).toHaveTextContent('Saved to your scores.');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('starts a new round on "Play again" after logging in, also if saving failed', async () => {
    const save = vi.fn<RoundsApi['save']>().mockRejectedValue(unreachable(0));
    const user = await startGame('/play/map-click', { rounds: { save } });
    await finishRound(user);
    const results = screen.getByRole('region', { name: /^Round complete/ });
    await user.click(within(results).getByRole('link', { name: 'Log in' }));
    await submitCredentials(user, 'Log in');
    await screen.findByRole('button', { name: 'Try again' });

    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
  });

  it('never saves a round kept after a 401 for another player', async () => {
    const save = vi
      .fn<RoundsApi['save']>()
      .mockRejectedValue(new ApiError('expired', { status: 401, reachedApi: true }));
    const user = await startGame('/play/map-click', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      rounds: { save },
    });
    await finishRound(user);

    const results = screen.getByRole('region', { name: /^Round complete/ });
    await within(results).findByText(/no longer logged in/);
    await user.click(within(results).getByRole('link', { name: 'Log in' }));
    await user.type(screen.getByLabelText('Username'), 'bob');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    // Bob gets a new round; Ann's is never sent as his.
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('starts a new round when the player logs in elsewhere, then picks the game', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    const user = await startGame('/play/map-click?region=europe&region=africa', {
      rounds: { save },
    });
    await finishRound(user);
    const results = screen.getByRole('region', { name: /^Round complete/ });
    await user.click(within(results).getByRole('link', { name: 'Back to the atlas' }));
    const header = screen.getByRole('navigation', { name: 'Account' });
    await user.click(within(header).getByRole('link', { name: 'Log in' }));
    await submitCredentials(user, 'Log in');

    await user.click(await screen.findByRole('link', { name: /find the country/i }));
    await user.click(screen.getByRole('link', { name: 'Start the round' }));
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it.each([
    ['opening the game anew', false],
    ['"Play again"', true],
  ])('starts a new round on %s, which drops the kept round', async (_, playAgain) => {
    const save = vi.fn(fakeRoundsApi().save);
    const path = '/play/map-click?region=europe&region=africa';
    let user = await startGame(path, { rounds: { save } });
    await finishRound(user);
    await screen.findByText(/to save this round/);
    if (playAgain) {
      await user.click(screen.getByRole('button', { name: 'Play again' }));
    } else {
      cleanup();
      const [pathname, search] = path.split('?');
      user = await startGame({ pathname, search: `?${search}`, key: 'anew' }, { rounds: { save } });
    }
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();

    // Logging in now doesn't bring the old round back.
    const header = screen.getByRole('navigation', { name: 'Account' });
    await user.click(within(header).getByRole('link', { name: 'Log in' }));
    await submitCredentials(user, 'Log in');
    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});

describe('Leaderboard link on the results (ADR 0014)', () => {
  /** Answers every question of a round right and waits for the results. */
  async function finishRound(user: ReturnType<typeof userEvent.setup>) {
    while (!screen.queryByRole('heading', { name: /^Round complete/ })) {
      await user.click(shape(currentTargets().target));
      await clickNext();
    }
  }

  it("links to the round's board", async () => {
    const user = await startGame('/play/map-click?region=europe');
    await finishRound(user);
    // The results' own link, not the header's.
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Leaderboard' }),
    ).toHaveAttribute('href', '/leaderboard/map-click?region=europe');
  });

  it('has no link for a round on several regions, which is on no board', async () => {
    const user = await startGame('/play/map-click?region=europe&region=africa');
    await finishRound(user);
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: 'Leaderboard' }),
    ).not.toBeInTheDocument();
  });

  it("has no link when the API can't be reached", async () => {
    const user = await startGame('/play/map-click', {
      auth: { getSession: () => Promise.reject(unreachable(0)) },
    });
    await finishRound(user);
    expect(screen.queryByRole('link', { name: 'Leaderboard' })).not.toBeInTheDocument();
  });
});
