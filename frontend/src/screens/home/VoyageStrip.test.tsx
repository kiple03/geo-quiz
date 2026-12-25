import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTrialVoyageApi } from '../../data/voyageTrial/trialVoyage';
import { renderApp } from '../../test/renderApp';

const strip = () => screen.getByRole('link', { name: /^Daily voyage/ });

beforeEach(() => {
  // jsdom has no dialogs to open.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

describe('the Daily voyage on the home page (ADR 0067)', () => {
  it('leads to the voyage, and says nothing of today’s country before the round', async () => {
    const { container } = renderApp('/');
    await waitFor(() => expect(strip()).toHaveAccessibleName(/^Daily voyage 3 days/));
    expect(strip()).toHaveAttribute('href', '/voyage');
    expect(within(strip()).getByText('?')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/bahamas/i);
  });

  it('shows the score, the time left and today’s stamp once the round is finished', async () => {
    const voyage = createTrialVoyageApi();
    await voyage.arrive('Ann');
    const { container } = renderApp('/', { voyage });
    await waitFor(() =>
      expect(strip()).toHaveAccessibleName(/^Daily voyage 8\/10 Next voyage in \d\d:\d\d$/),
    );
    expect(within(strip()).queryByText('?')).toBeNull();
    expect(container.querySelector('.home-journal-stamp')).toHaveAttribute(
      'src',
      expect.stringContaining('stamp-bahamas'),
    );
    // Its own page shows the result as well, and no second round.
    await userEvent.click(strip());
    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
  });

  it('still leads there if the voyage can’t be had', async () => {
    renderApp('/', { voyage: { voyage: () => Promise.reject(new Error('boom')) } });
    await screen.findByRole('link', { name: 'Log in' });
    expect(strip()).toHaveAttribute('href', '/voyage');
    expect(screen.queryByRole('button', { name: 'Your journal' })).toBeNull();
  });

  it('opens the journal', async () => {
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Your journal' }));
    const journal = await screen.findByRole('dialog', { name: 'Your journal' });
    expect(await within(journal).findByRole('button', { name: 'January' })).toBeInTheDocument();
  });
});
