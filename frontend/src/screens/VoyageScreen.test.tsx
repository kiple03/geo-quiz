import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';

/** The round's stand-in takes 1.9 s; the new stamp is looked at for 2.5 s. */
const WAIT = { timeout: 4000 };

beforeEach(() => {
  // jsdom has no dialogs to open.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

describe('VoyageScreen', () => {
  it('shows the days so far, and nothing of today’s country before the round', async () => {
    const { container } = renderApp('/voyage');

    expect(await screen.findByAltText('Norway, 1 Jan')).toBeInTheDocument();
    expect(screen.getByAltText('Ireland, 3 Jan, missed')).toBeInTheDocument();
    expect(screen.getByText(/Voyage has lasted/)).toHaveTextContent('Voyage has lasted 3 days');
    expect(container.innerHTML).not.toMatch(/bahamas|board-sea/i);
  });

  it('arrives in the country once the round is finished', async () => {
    renderApp('/voyage', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
    });
    await screen.findByRole('link', { name: /Discoveries/ });

    await userEvent.click(screen.getByRole('button', { name: 'Start today’s voyage' }));

    const press = await screen.findByRole('button', { name: 'Press the stamp' }, WAIT);
    expect(screen.queryByAltText('Stamp: The Bahamas')).not.toBeInTheDocument();
    await userEvent.click(press);
    expect(await screen.findByAltText('Stamp: The Bahamas', undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByAltText('The Bahamas, 7 Jan')).toBeInTheDocument();
    expect(screen.getByText(/Voyage has lasted/)).toHaveTextContent('Voyage has lasted 4 days');
    const board = screen.getByRole('region', { name: 'Daily leaderboard' });
    expect(within(board).getAllByRole('listitem')[3]).toHaveTextContent('4Ann8/10 · 1:04.3');
    expect(screen.queryByRole('button', { name: /Start/ })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'You have arrived: The Bahamas' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'About the Bahamas' }));
    const atlas = screen.getByRole('dialog', { name: 'The Bahamas' });
    expect(within(atlas).getByText('63 metres')).toBeInTheDocument();
    await userEvent.click(within(atlas).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 10_000);

  it('opens the journal on the months, and a month on its stamps', async () => {
    const { container } = renderApp('/voyage');
    await screen.findByAltText('Norway, 1 Jan');
    const smallBook = screen.getByRole('button', { name: 'Your journal' });
    await userEvent.click(smallBook);

    const journal = await screen.findByRole('dialog', { name: 'Your journal' });
    await userEvent.click(await within(journal).findByRole('button', { name: 'January' }));
    const norway = await within(journal).findByRole('button', { name: 'Norway, 1 Jan' });
    expect(within(journal).getByAltText('3 Jan, missed')).toBeInTheDocument();
    expect(within(journal).getByText('7 Jan')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/bahamas/i);

    await userEvent.click(norway);
    await userEvent.click(within(journal).getByRole('button', { name: 'Norway, close' }));
    expect(norway).toHaveFocus();
    // No week after this one yet, so no corner that turns to it.
    expect(within(journal).queryByRole('button', { name: 'Turn the page' })).toBeNull();
    await userEvent.click(within(journal).getByRole('button', { name: 'Page back' }));
    await userEvent.click(await within(journal).findByRole('button', { name: 'Turn the page' }));
    await userEvent.click(within(journal).getByRole('button', { name: 'January, all months' }));
    await userEvent.click(
      await within(journal).findByRole('button', { name: 'Close the journal' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
