import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Voyage } from '../../data/voyage';
import { createTrialVoyageApi } from '../../data/voyageTrial/trialVoyage';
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
    const asked = () => new Promise<Voyage | null>((resolve) => (answer = resolve));
    const home = () => document.querySelector('.home');
    const place = () => screen.queryByRole('link', { name: /^Daily voyage/ });

    const first = renderApp('/', { voyage: { voyage: asked }, firstVisit: true });
    await screen.findByRole('link', { name: 'Log in' });
    expect(home()).toHaveClass('home--waiting');
    // The intro lights what may still move.
    expect(screen.queryByRole('dialog')).toBeNull();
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
    localStorage.setItem('geo-quiz.voyageHere', 'none 2026-12-31');
    const third = renderApp('/', { voyage: { voyage: asked } });
    expect(home()).toHaveClass('home--waiting');
    await screen.findByRole('link', { name: 'Log in' });
    const voyage = await createTrialVoyageApi().voyage();
    await act(async () => answer(voyage));
    expect(home()).not.toHaveClass('home--waiting');
    third.unmount();

    renderApp('/', { voyage: { voyage: asked } });
    expect(home()).not.toHaveClass('home--waiting');
    expect(place()).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Log in' });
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
