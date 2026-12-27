import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
