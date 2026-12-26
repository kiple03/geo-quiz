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

    expect(await screen.findByAltText('Canada, 1 Jan')).toBeInTheDocument();
    expect(screen.getByAltText('Guatemala, 6 Jan')).toBeInTheDocument();
    expect(screen.getByText(/has lasted/)).toHaveTextContent('Voyage has lasted 6 days');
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
    expect(screen.getByText(/has lasted/)).toHaveTextContent('Voyage has lasted 7 days');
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
    await screen.findByAltText('Canada, 1 Jan');
    const smallBook = screen.getByRole('button', { name: 'Your journal' });
    await userEvent.click(smallBook);

    const journal = await screen.findByRole('dialog', { name: 'Your journal' });
    await userEvent.click(await within(journal).findByRole('button', { name: 'January' }));
    const canada = await within(journal).findByRole('button', { name: 'Canada, 1 Jan' });
    expect(within(journal).getByText('7 Jan')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/bahamas/i);

    await userEvent.click(canada);
    await userEvent.click(within(journal).getByRole('button', { name: 'Canada, close' }));
    expect(canada).toHaveFocus();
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

  describe('on other weeks', () => {
    // The made-up weeks are chosen in the address.
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('lies under a danger on a Sunday, and earns a day off', async () => {
      window.history.replaceState(null, '', '/voyage?sunday=sand');
      const { container } = renderApp('/voyage');

      expect(await screen.findByText(/unknown behind a sandstorm/)).toBeInTheDocument();
      expect(container.innerHTML).not.toMatch(/libya|board-desert/i);
      await userEvent.click(screen.getByRole('button', { name: 'Start today’s voyage' }));
      expect(screen.getByText('Ten questions, all typed')).toBeInTheDocument();
      await userEvent.click(await screen.findByRole('button', { name: 'Press the stamp' }, WAIT));

      expect(await screen.findByText(/You earned a day off/, undefined, WAIT)).toBeInTheDocument();
      expect(await screen.findByAltText('Stamp: Libya', undefined, WAIT)).toBeInTheDocument();
      expect(screen.queryByText(/sandstorm/)).not.toBeInTheDocument();
      // It is kept in the journal.
      await userEvent.click(screen.getByRole('button', { name: 'Your journal' }));
      expect(await screen.findByRole('button', { name: 'Your day off' })).toBeInTheDocument();
    }, 15_000);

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
      expect(screen.getByText(/has lasted/)).toHaveTextContent('Voyage has lasted 5 days');
      await userEvent.click(within(journal).getByRole('button', { name: 'Close the journal' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }, 10_000);

    it('keeps the day off when two days are missed', async () => {
      window.history.replaceState(null, '', '/voyage?dayoff=2');
      renderApp('/voyage');
      await screen.findByAltText('Switzerland, 5 Jan, missed');
      expect(screen.getByText(/has lasted/)).toHaveTextContent('Voyage has lasted 0 days');
      await userEvent.click(screen.getByRole('button', { name: 'Your journal' }));
      expect(await screen.findByRole('button', { name: 'Your day off' })).toBeInTheDocument();
      const journal = screen.getByRole('dialog', { name: 'Your journal' });
      await userEvent.click(within(journal).getByRole('button', { name: 'January' }));
      expect(await within(journal).findByAltText('5 Jan, missed')).toBeInTheDocument();
    });
  });
});
