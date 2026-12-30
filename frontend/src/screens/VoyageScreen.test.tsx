import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { factsLoader } from '../data/countryFacts';
import type { CountryFacts } from '../data/facts';
import { createTrialVoyageApi } from '../data/voyageTrial/trialVoyage';
// Loaded by the made-up week when the round is done: here beforehand, as the clock is a fake one.
import '../data/voyageTrial/trialArrival';
import { saveMotionChoice } from '../settings/motion';
import { fakeClock } from '../test/clock';
import { renderApp } from '../test/renderApp';

const BAHAMAS: CountryFacts = {
  know: ['At *Pig Beach*, the pigs swim out to meet the boats.'],
  area: { km2: 13_943, compare: 'GBR', text: 'The United Kingdom is about 17 times as big' },
  peak: { name: 'Mount Alvernia', m: 63 },
  landscape: 'Long, flat coral islands',
  weather: 'Warm all year',
  coastKm: 3542,
  people: 415_306,
  peopleRank: 'Only 25 countries have fewer',
  languages: 'English',
  capitalPeople: ['Nassau', 280_000],
  timeZone: 'America/Nassau',
  money: 'Bahamian dollar',
};

/** The round's stand-in takes 1.9 s; the new stamp is looked at for 2.5 s. */
const WAIT = { timeout: 8000 };

fakeClock();
let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  // jsdom has no dialogs to open.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

/** Presses a button in the journal, once the open book lies still. */
async function press(journal: HTMLElement, name: string) {
  const button = () => within(journal).getByRole('button', { name });
  await waitFor(() => expect(button().closest('[inert]')).toBeNull(), WAIT);
  await user.click(button());
}

describe('VoyageScreen', () => {
  it('shows the days so far, and nothing of today’s country before the round', async () => {
    const { container } = renderApp('/voyage');

    expect(await screen.findByAltText('Canada, 1 Jan')).toBeInTheDocument();
    expect(screen.getByAltText('Guatemala, 6 Jan')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Your answers' })).toBeNull();
    expect(screen.getByText(/^Day/)).toHaveTextContent('Day 6');
    expect(screen.getByText(/unknown in the mist/)).toBeInTheDocument();
    // The boat they go on with would give away that they cross the sea.
    expect(container.innerHTML).not.toMatch(/bahamas|scenes\/sea|--at: 13804/i);
  });

  it('tells how the voyage works, its pictures loaded only once it is opened', async () => {
    const { container } = renderApp('/voyage');
    const seal = await screen.findByRole('button', { name: 'How the voyage works' });
    expect(container.querySelector('.howto img')).toBeNull();

    await waitFor(() => expect(seal).toBeEnabled());
    await user.click(seal);
    const page = screen.getByRole('dialog', { name: 'How the voyage works' });
    expect(within(page).getByText('Ten questions, one try')).toBeInTheDocument();
    expect(within(page).getByText(/from midnight CES?T\./)).toBeInTheDocument();

    await user.click(within(page).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('can’t tell how it works while the page may still change under it', async () => {
    renderApp('/voyage', { voyage: { voyage: () => new Promise(() => {}) } });
    expect(await screen.findByRole('button', { name: 'How the voyage works' })).toBeDisabled();
  });

  it('opens the journal for a used day off once, after how it works has been read', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    renderApp('/voyage', {
      voyage: { voyage: () => Promise.resolve({ ...week, dayOffUsed: true }) },
    });
    const seal = await screen.findByRole('button', { name: 'How the voyage works' });
    await waitFor(() => expect(seal).toBeEnabled());
    await user.click(seal);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    const page = screen.getByRole('dialog');
    expect(page).toHaveAccessibleName('How the voyage works');

    // jsdom's dialog doesn't say so by itself.
    await user.click(within(page).getByRole('button', { name: 'Close' }));
    fireEvent(page, new Event('close'));
    const journal = await screen.findByRole('dialog', undefined, WAIT);
    expect(journal).toHaveAccessibleName(/journal/i);

    await press(journal, 'Close the journal');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    await user.click(seal);
    const again = screen.getByRole('dialog');
    await user.click(within(again).getByRole('button', { name: 'Close' }));
    fireEvent(again, new Event('close'));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('starts a player’s voyage on day 1', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    const days = week.days.map((day) => ({ ...day, missed: true, early: true }));
    const { container } = renderApp('/voyage', {
      voyage: { voyage: () => Promise.resolve({ ...week, days, streak: 0 }) },
    });

    expect(await screen.findByRole('button', { name: 'Start your voyage' })).toBeEnabled();
    expect(screen.getByText(/^Day/)).toHaveTextContent('Day 1');
    // They were never in yesterday's country.
    expect(container.querySelector('[data-part^="walker"]')).toBeNull();
  });

  it('has what the voyage set out from in ink lines too, for who missed the first day', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    const picture = (url: string) => ({ url, from: 0, width: 100 });
    const ink = picture('first-ink.webp');
    const days = week.days.map((day) => ({ ...day, missed: true, early: true, ink }));
    const voyage = { ...week, days, before: [picture('harbour.webp')] };
    const beforeInk = picture('harbour-ink.webp');
    const { container } = renderApp('/voyage', {
      voyage: { voyage: () => Promise.resolve({ ...voyage, beforeInk }) },
    });
    await screen.findByAltText('Guatemala, 6 Jan, before you joined');
    expect(container.querySelector('[src="harbour-ink.webp"]')).toBeInTheDocument();
    expect(container.querySelector('[src="harbour.webp"]')).toBeNull();
    // One piece of paper with the days after it.
    expect(container.querySelector('.journey-missed')).toHaveClass('journey-missed--goes-on');
  });

  it('has mist between two countries in front of the crew, and today’s only after the round', async () => {
    const trial = createTrialVoyageApi();
    const week = (await trial.voyage())!;
    const veil = (url: string) => ({ url, from: 10_800, width: 1800 });
    const days = week.days.map((day, i) => (i === 5 ? { ...day, veil: veil('mist-6.webp') } : day));
    const arrive = async () => {
      const arrival = await trial.arrive(null);
      return { ...arrival, day: { ...arrival.day, veil: veil('mist-7.webp') } };
    };
    const { container } = renderApp('/voyage', {
      voyage: { voyage: () => Promise.resolve({ ...week, days }), arrive },
    });
    await screen.findByAltText('Guatemala, 6 Jan');
    const veils = () => [...container.querySelectorAll('.journey-veil')];
    expect(veils().map((mist) => mist.getAttribute('src'))).toEqual(['mist-6.webp']);
    // Later in the page: over them.
    const walker = container.querySelector('[data-part="walker-0"]')!;
    expect(
      walker.compareDocumentPosition(veils()[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Start today’s voyage' }));
    await screen.findByRole('dialog', undefined, WAIT);
    expect(veils().map((mist) => mist.getAttribute('src'))).toEqual(['mist-6.webp', 'mist-7.webp']);
  });

  it('has a balloon only once its day is reached, and then where it landed', async () => {
    const trial = createTrialVoyageApi();
    const week = (await trial.voyage())!;
    const craft = (name: string) => ({
      kind: 'balloon' as const,
      url: `${name}.webp`,
      crewUrl: `${name}-crew.webp`,
    });
    const { container } = renderApp('/voyage', {
      voyage: {
        voyage: () =>
          Promise.resolve({ ...week, left: [{ ride: null, craft: craft('earlier'), at: 5000 }] }),
        arrive: async () => {
          const arrival = await trial.arrive!(null);
          const { from, to } = arrival.way[0];
          return {
            ...arrival,
            way: [
              { ride: null, from, to },
              { ride: null, craft: craft('today'), from: 13_000, to: 14_000 },
              { ride: null, from: 14_900, to: 14_900 },
            ],
            front: { url: 'trees.webp', from: 13_000, width: 500 },
          };
        },
      },
    });
    const pictures = (name: string) => container.querySelectorAll(`.journey img[src^="${name}"]`);

    await user.click(await screen.findByRole('button', { name: 'Start today’s voyage' }));
    // Of an earlier day: empty, and loaded only where it is looked at.
    expect(pictures('earlier')).toHaveLength(1);
    expect(pictures('earlier')[0]).toHaveAttribute('loading', 'lazy');
    expect(pictures('today')).toHaveLength(0);

    await screen.findByAltText('The Bahamas, 7 Jan', {}, WAIT);
    const balloon = container.querySelector<HTMLElement>('[data-part="ride-1"]')!;
    expect(balloon.style.getPropertyValue('--at')).toBe('14000');
    // The crew has got off, and what it passed behind is in the painting.
    expect(pictures('today')).toHaveLength(1);
    expect(pictures('today')[0]).toHaveAttribute('src', 'today.webp');
    expect(balloon.querySelector('.journey-puff')).toBeNull();
    expect(pictures('trees')).toHaveLength(0);
  });

  it('has the crew sit on its yaks the day after, and a pack stand where it stopped', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    const craft = (kind: 'pack' | 'yaks') => ({
      kind,
      url: `${kind}.webp`,
      crewUrl: `${kind}-steps.webp`,
    });
    const { container } = renderApp('/voyage', {
      voyage: {
        voyage: () =>
          Promise.resolve({
            ...week,
            rest: { ride: null, craft: craft('yaks'), at: 12_470 },
            left: [{ ride: null, craft: craft('pack'), at: 5000 }],
          }),
      },
    });
    await screen.findByRole('button', { name: 'Start today’s voyage' });

    const yaks = container.querySelector<HTMLElement>('[data-part="ride-0"]')!;
    expect(yaks.style.getPropertyValue('--at')).toBe('12470');
    expect(yaks.querySelector('[data-craft="empty"]')).toHaveStyle({ opacity: '0' });
    const team = yaks.querySelector<HTMLElement>('[data-craft="team"]')!;
    expect(team.style.opacity).toBe('');
    expect(team.style.backgroundImage).toContain('yaks-steps.webp');
    expect(container.querySelector('[data-part="walker-0"]')).toHaveStyle({ opacity: '0' });
    // Nobody walks it any more: its steps aren't loaded.
    expect(container.querySelectorAll('.journey-craft--pack img')).toHaveLength(1);
    expect(container.innerHTML).not.toContain('pack-steps');
  });

  it('rests at the crew far into the voyage, where the painting isn’t whole px high', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    const box = { clientHeight: 279, clientWidth: 390, scrollWidth: 100_000 };
    for (const [name, value] of Object.entries(box)) {
      vi.spyOn(Element.prototype, name as keyof typeof box, 'get').mockReturnValue(value);
    }
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 390, 278.5),
    );
    try {
      const rest = { ride: 'boat', at: 200_000 } as const;
      renderApp('/voyage', { voyage: { voyage: () => Promise.resolve({ ...week, rest }) } });
      const view = await screen.findByRole('region', { name: 'The journey so far' });
      expect(view.scrollLeft).toBeCloseTo((200_000 / 800) * 278.5 - 390 / 2);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('is on day 1 again after missed days, without calling it their first', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    renderApp('/voyage', { voyage: { voyage: () => Promise.resolve({ ...week, streak: 0 }) } });

    expect(await screen.findByText(/^Day/)).toHaveTextContent('Day 1');
    expect(screen.getByRole('button', { name: 'Start today’s voyage' })).toBeEnabled();
  });

  it('arrives in the country once the round is finished', async () => {
    const loadFacts = vi.spyOn(factsLoader, 'country').mockResolvedValue(BAHAMAS);
    renderApp('/voyage', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
    });
    await screen.findByRole('link', { name: /Discoveries/ });

    // Asking for them would give the country away.
    expect(loadFacts).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Start today’s voyage' }));

    const press = await screen.findByRole('button', { name: 'Press the stamp' }, WAIT);
    expect(screen.queryByAltText('Stamp: The Bahamas')).not.toBeInTheDocument();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await user.click(press);
    expect(await screen.findByAltText('Stamp: The Bahamas', undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByAltText('The Bahamas, 7 Jan')).toBeInTheDocument();
    expect(screen.getByText(/^Day/)).toHaveTextContent('Day 7');
    expect(screen.queryByText('Log in today to keep your stamp')).not.toBeInTheDocument();
    const board = screen.getByRole('region', { name: 'Daily leaderboard' });
    const answers = within(screen.getByRole('list', { name: 'Your answers' })).getAllByRole(
      'listitem',
    );
    expect(answers).toHaveLength(10);
    expect(
      answers.filter((answer) => within(answer).queryByRole('img', { name: 'Wrong' })),
    ).toHaveLength(2);
    expect(answers[9]).toHaveTextContent('The Bahamas');
    expect(within(board).getAllByRole('listitem')[3]).toHaveTextContent('4Ann8/10 · 1:04.3');
    expect(screen.queryByRole('button', { name: /Start/ })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'You have arrived: The Bahamas' })).toHaveFocus();
    // The page stays at the painting.
    expect(scrolled).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');

    await user.click(screen.getByRole('button', { name: 'About the Bahamas' }));
    const page = screen.getByRole('dialog', { name: 'The Bahamas' });
    expect(await within(page).findByText('Mount Alvernia')).toBeInTheDocument();
    expect(within(page).getByText('63 m')).toBeInTheDocument();
    // Its clock goes on: the page was made with the results.
    const shown = within(page).getByText(/^\d+:\d\d$/).textContent;
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 40 * 60_000);
    await waitFor(() => expect(within(page).queryByText(shown)).toBeNull(), WAIT);
    later.mockRestore();
    expect(within(page).getByText('In the capital')).toBeInTheDocument();
    // An island has no neighbours, and what isn't known is left out.
    expect(within(page).queryByText(/neighbour/)).not.toBeInTheDocument();
    expect(within(page).queryByText('Religion')).not.toBeInTheDocument();
    await user.click(within(page).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for the facts again when its page is opened again', async () => {
    const loadFacts = vi.spyOn(factsLoader, 'country').mockRejectedValueOnce(new Error('Down'));
    const trial = createTrialVoyageApi();
    await trial.arrive('Ann');
    renderApp('/voyage', { voyage: trial });
    await screen.findByAltText('Stamp: The Bahamas');
    await waitFor(() => expect(loadFacts).toHaveBeenCalledOnce());
    loadFacts.mockResolvedValue(BAHAMAS);
    await user.click(screen.getByRole('button', { name: 'About the Bahamas' }));
    const page = screen.getByRole('dialog', { name: 'The Bahamas' });
    expect(await within(page).findByText('Mount Alvernia')).toBeInTheDocument();
    expect(within(page).queryByRole('alert')).toBeNull();
    // What is there isn't loaded again.
    await user.click(within(page).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'About the Bahamas' }));
    expect(loadFacts).toHaveBeenCalledTimes(2);
  });

  it('shows the results when the browser closes the journal by itself', async () => {
    renderApp('/voyage');
    await user.click(await screen.findByRole('button', { name: 'Start today’s voyage' }));
    const journal = await screen.findByRole<HTMLDialogElement>('dialog', undefined, WAIT);
    // As Chrome does on a second Escape, whatever the page says.
    journal.close();
    fireEvent(journal, new Event('close'));

    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Your journal' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'You have arrived: The Bahamas' })).toHaveFocus();
  });

  it('asks a player who isn’t logged in to log in today, until the day is over', async () => {
    renderApp('/voyage');
    expect(screen.queryByText('Log in today to keep your stamp')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Start today’s voyage' }));
    await user.click(await screen.findByRole('button', { name: 'Press the stamp' }, WAIT));

    const note = (await screen.findByText('Log in today to keep your stamp', undefined, WAIT))
      .parentElement!;
    expect(within(note).getByRole('link', { name: 'Register' })).toHaveAttribute(
      'href',
      '/register',
    );
    await user.click(within(note).getByRole('link', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('lets the player skip the way there', async () => {
    // jsdom animates nothing: here it never ends.
    const animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel: vi.fn() }));
    Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true });
    Object.defineProperty(document, 'timeline', { value: { currentTime: 0 }, configurable: true });
    saveMotionChoice('on');
    try {
      renderApp('/voyage');
      await user.click(await screen.findByRole('button', { name: 'Start today’s voyage' }));
      const skip = await screen.findByRole('button', { name: 'Skip' }, WAIT);
      await waitFor(() => expect(skip).toHaveFocus());
      expect(animate).toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await user.click(skip);
      expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
    } finally {
      saveMotionChoice('device');
      Reflect.deleteProperty(Element.prototype, 'animate');
      Reflect.deleteProperty(document, 'timeline');
    }
  });

  it('opens the journal on the months, and a month on its stamps', async () => {
    const { container } = renderApp('/voyage');
    await screen.findByAltText('Canada, 1 Jan');
    const smallBook = screen.getByRole('button', { name: 'Your journal' });
    await user.click(smallBook);

    const journal = await screen.findByRole('dialog', { name: 'Your journal' });
    await press(journal, 'January');
    const canada = await within(journal).findByRole('button', { name: 'Canada, 1 Jan' });
    expect(within(journal).getByText('7 Jan')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/bahamas/i);

    await press(journal, 'Canada, 1 Jan');
    await press(journal, 'Canada, close');
    expect(canada).toHaveFocus();
    // To the end of January, whose last page has the days left over; February stays sealed.
    for (let page = 0; page < 4; page++) await press(journal, 'Turn the page');
    expect(await within(journal).findByText('31 Jan')).toBeInTheDocument();
    await press(journal, 'Page back');
    await press(journal, 'Turn the page');
    await waitFor(() => {
      const back = within(journal).getByRole('button', { name: 'Page back' });
      expect(back.closest('[inert]')).toBeNull();
    });
    expect(within(journal).queryByRole('button', { name: 'Turn the page' })).toBeNull();
    await press(journal, 'January, all months');
    expect(
      await within(journal).findByRole('button', { name: 'February' }, { timeout: 5000 }),
    ).toBeDisabled();
    await press(journal, 'Close the journal');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('has an earlier month’s stamps ready before its page turns', async () => {
    const week = (await createTrialVoyageApi().voyage())!;
    const days = Array.from({ length: 40 }, (_, i) => {
      const day = week.days[i % week.days.length];
      return { ...day, missed: false, stamp: { ...day.stamp, url: `stamp-${i}.webp` } };
    });
    let comes = () => {};
    const stamp = new Promise<void>((resolve) => (comes = resolve));
    HTMLImageElement.prototype.decode = function () {
      return this.src.endsWith('stamp-3.webp') ? stamp : Promise.resolve();
    };
    try {
      renderApp('/voyage', {
        voyage: { voyage: () => Promise.resolve({ ...week, length: 60, days }) },
      });
      const smallBook = await screen.findByRole('button', { name: 'Your journal' });
      // The voyage has to be there first.
      await waitFor(() => expect(smallBook).toBeEnabled());
      await user.click(smallBook);
      const journal = await screen.findByRole('dialog', { name: 'Your journal' });
      await press(journal, 'January');
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(journal.innerHTML).not.toContain('stamp-3.webp');
      comes();
      expect(await within(journal).findByRole('button', { name: /, 4 Jan$/ })).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
    }
  });

  describe('on other weeks', () => {
    // The made-up weeks are chosen in the address.
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('lies under a danger on a Sunday, and earns a day off', async () => {
      window.history.replaceState(null, '', '/voyage?sunday=sand');
      const { container } = renderApp('/voyage');

      expect(await screen.findByText(/unknown behind a sandstorm/)).toBeInTheDocument();
      expect(container.innerHTML).not.toMatch(/libya|scenes\/desert/i);
      await user.click(screen.getByRole('button', { name: 'Start today’s voyage' }));
      expect(screen.getByText('Ten questions, all typed')).toBeInTheDocument();
      await user.click(await screen.findByRole('button', { name: 'Press the stamp' }, WAIT));

      expect(await screen.findByText(/You earned a day off/, undefined, WAIT)).toBeInTheDocument();
      expect(await screen.findByAltText('Stamp: Libya', undefined, WAIT)).toBeInTheDocument();
      expect(screen.queryByText(/sandstorm/)).not.toBeInTheDocument();
      // It is kept in the journal.
      await user.click(screen.getByRole('button', { name: 'Your journal' }));
      expect(await screen.findByRole('button', { name: 'Your day off' })).toBeInTheDocument();
    });

    it('shows the day off that saved the voyage, once', async () => {
      window.history.replaceState(null, '', '/voyage?dayoff');
      renderApp('/voyage');

      const journal = await screen.findByRole('dialog', { name: 'Your journal' }, WAIT);
      expect(
        await within(journal).findByText(/Your day off saved the voyage/, undefined, WAIT),
      ).toBeInTheDocument();
      expect(
        await within(journal).findByAltText('6 Jan, missed, saved by a day off', undefined, WAIT),
      ).toBeInTheDocument();
      expect(screen.getByText(/^Day/)).toHaveTextContent('Day 5');
      await user.click(within(journal).getByRole('button', { name: 'Close the journal' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('keeps the day off when two days are missed', async () => {
      window.history.replaceState(null, '', '/voyage?dayoff=2');
      renderApp('/voyage');
      await screen.findByAltText('Switzerland, 5 Jan, missed');
      expect(screen.getByText(/^Day/)).toHaveTextContent('Day 1');
      await user.click(screen.getByRole('button', { name: 'Your journal' }));
      expect(await screen.findByRole('button', { name: 'Your day off' })).toBeInTheDocument();
      const journal = screen.getByRole('dialog', { name: 'Your journal' });
      await press(journal, 'January');
      expect(await within(journal).findByAltText('5 Jan, missed')).toBeInTheDocument();

      // The storms are over the next time: the stamps lie there in grey.
      await press(journal, 'Close the journal');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
      await user.click(screen.getByRole('button', { name: 'Your journal' }));
      const again = await screen.findByRole('dialog', { name: 'Your journal' });
      await press(again, 'January');
      const grey = { name: 'Switzerland, 5 Jan, missed' };
      expect(await within(again).findByRole('img', grey)).toBeInTheDocument();
      expect(within(again).queryByAltText('5 Jan, missed')).toBeNull();
    });
  });
});
