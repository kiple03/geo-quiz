import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Voyage } from '../../data/voyage';
import { createTrialVoyageApi } from '../../data/voyageTrial/trialVoyage';
import { logOutFromHeader } from '../../test/accountMenu';
import { renderApp } from '../../test/renderApp';

const strip = () => screen.getByRole('link', { name: /^Daily voyage/ });

describe('the Daily voyage on the home page (ADR 0067)', () => {
  it('leads to the voyage, and says nothing of today’s country before the round', async () => {
    const { container } = renderApp('/');
    await waitFor(() => expect(strip()).toHaveAccessibleName(/^Daily voyage 6 days/));
    expect(strip()).toHaveAttribute('href', '/voyage');
    // Nor of the ride that waits further on.
    expect(container.innerHTML).not.toMatch(/bahamas|--at: 13804/i);
    expect(container.querySelector('.journey-mist')).toBeInTheDocument();
  });

  it('shows the score and the time left once the round is finished', async () => {
    const voyage = createTrialVoyageApi();
    await voyage.arrive('Ann');
    renderApp('/', { voyage });
    await waitFor(() =>
      expect(strip()).toHaveAccessibleName(/^Daily voyage 8\/10 Next voyage in \d\d:\d\d$/),
    );
    // Its own page shows the result as well, and no second round.
    await userEvent.click(strip());
    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
  });

  it('has the mist between two countries in front of the crew', async () => {
    const trial = createTrialVoyageApi();
    const { day, ...arrival } = await trial.arrive('Ann');
    const week = (await trial.voyage())!;
    const veil = { url: 'mist-7.webp', from: 14_000, width: 1800 };
    const { container } = renderApp('/', {
      voyage: {
        voyage: () => Promise.resolve({ ...week, arrival: { ...arrival, day: { ...day, veil } } }),
      },
    });
    const mist = await waitFor(() => {
      const found = container.querySelector('.journey-veil');
      expect(found).toHaveAttribute('src', 'mist-7.webp');
      return found!;
    });
    const walker = container.querySelector('[data-part="walker-0"]')!;
    expect(walker.compareDocumentPosition(mist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('still leads there if the voyage can’t be had', async () => {
    renderApp('/', { voyage: { voyage: () => Promise.reject(new Error('boom')) } });
    await screen.findByRole('link', { name: 'Log in' });
    expect(strip()).toHaveAttribute('href', '/voyage');
  });

  it('shows the page once it is known whether there is a voyage, then remembers it', async () => {
    let answer: (voyage: Voyage | null) => void = () => {};
    const asked = vi.fn(() => new Promise<Voyage | null>((resolve) => (answer = resolve)));
    const home = () => document.querySelector('.home');
    const place = () => screen.queryByRole('link', { name: /^Daily voyage/ });

    const first = renderApp('/', { voyage: { voyage: asked }, firstVisit: true });
    // At once: the page doesn't wait for an answer for long.
    expect(home()).toHaveClass('home--waiting');
    // The intro lights what may still move.
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByRole('link', { name: 'Log in' });
    // Asked right after the header changes, not always before it is seen here.
    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    await act(async () => answer(null));
    expect(home()).not.toHaveClass('home--waiting');
    expect(place()).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Pick a region' })).toBeInTheDocument();
    first.unmount();

    // The same day there is no place for it, and nothing to wait for.
    const second = renderApp('/', { voyage: { voyage: asked } });
    expect(home()).not.toHaveClass('home--waiting');
    expect(place()).toBeNull();
    second.unmount();

    // The next day there may be one.
    asked.mockClear();
    localStorage.setItem('geo-quiz.voyageHere', 'none 2026-12-31');
    const third = renderApp('/', { voyage: { voyage: asked } });
    expect(home()).toHaveClass('home--waiting');
    await screen.findByRole('link', { name: 'Log in' });
    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    const voyage = await createTrialVoyageApi().voyage();
    await act(async () => answer(voyage));
    expect(home()).not.toHaveClass('home--waiting');
    third.unmount();

    renderApp('/', { voyage: { voyage: asked } });
    expect(home()).not.toHaveClass('home--waiting');
    expect(place()).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Log in' });
  });

  it('stays as it is while the voyage is asked for again after a logout', async () => {
    let answer: (voyage: Voyage | null) => void = () => {};
    const asked = vi.fn(() => new Promise<Voyage | null>((resolve) => (answer = resolve)));
    const auth = { getSession: () => Promise.resolve({ username: 'Ann' }) };
    renderApp('/', { voyage: { voyage: asked }, auth });
    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
    await act(async () => answer(null));
    await logOutFromHeader(userEvent.setup());
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    expect(document.querySelector('.home')).not.toHaveClass('home--waiting');
    expect(screen.queryByRole('link', { name: /^Daily voyage/ })).toBeNull();
    await act(async () => answer(null));
  });

  it('comes back for a player whose voyage was there before another’s failed', async () => {
    const week = await createTrialVoyageApi().voyage();
    const asked = vi.fn(() => Promise.resolve(week));
    const getSession = vi.fn(() => Promise.reject<{ username: string }>(new Error('Down')));
    renderApp('/', { voyage: { voyage: asked }, auth: { getSession } });
    await waitFor(() => expect(strip()).toHaveAccessibleName(/^Daily voyage 6 days/));
    asked.mockRejectedValueOnce(new Error('boom'));
    getSession.mockResolvedValue({ username: 'Ann' });
    fireEvent.focus(window);
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    await logOutFromHeader(userEvent.setup());
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(strip()).toHaveAccessibleName(/^Daily voyage 6 days/));
  });

  it('comes between the title and the book', async () => {
    renderApp('/');
    const book = screen.getByRole('radio', { name: 'Whole world' });
    const title = screen.getByRole('heading', { level: 1 });
    const { DOCUMENT_POSITION_FOLLOWING: after } = Node;
    expect(title.compareDocumentPosition(strip()) & after).toBeTruthy();
    expect(strip().compareDocumentPosition(book) & after).toBeTruthy();
    await screen.findByRole('link', { name: 'Log in' });
  });
});
