import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { Progress } from '../data/progress';
import { renderApp } from '../test/renderApp';

const auth = { getSession: () => Promise.resolve({ username: 'Ann' }) };

/** Alphaland (Europe) found, its capital seen once; Betaland (Africa) seen once. */
const mine: Progress = {
  countries: new Map([
    ['AAA', 'discovered'],
    ['BBB', 'spotted'],
  ]),
  capitals: new Map([['AAA', 'spotted']]),
  flags: new Map(),
};
const progress = { mine: () => Promise.resolve(mine) };

const slot = () => document.querySelector('.globe-slot');

describe('Discoveries (/me, ADRs 0057 and 0059)', () => {
  it('has two tabs, and how many countries are discovered on each globe', async () => {
    renderApp('/me', { auth, progress });
    expect(
      await screen.findByRole('radio', { name: /^Countries\s*1\s*of 2\s*discovered$/ }),
    ).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Capitals\s*0\s*of 2/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /^Flags\s*0\s*of 2/ })).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 1, name: 'Discoveries' })).toBeInTheDocument();
    const tabs = within(screen.getByRole('navigation', { name: 'Your discoveries' }));
    expect(tabs.getByRole('link', { name: 'Globe' })).toHaveAttribute('aria-current', 'page');
    expect(tabs.getByRole('link', { name: 'Scores' })).toHaveAttribute('href', '/scores');
    expect(screen.getByText('1 discovered, 0 undiscovered')).toBeInTheDocument();
    expect(slot()).toHaveTextContent('Discovered right in two rounds');
  });

  it('counts each region on the chosen map, and says when one is finished', async () => {
    const user = userEvent.setup();
    renderApp('/me', { auth, progress });
    const europe = await screen.findByRole('button', { name: /^Europe/ });
    expect(europe).toHaveAccessibleName(/1 of 1\s*discovered,\s*finished/);
    expect(screen.getByRole('button', { name: /^Africa/ })).toHaveAccessibleName(
      /0 of 1\s*discovered,\s*1 spotted, 0 undiscovered/,
    );
    await user.click(screen.getByRole('radio', { name: /^Capitals/ }));
    expect(screen.getByRole('button', { name: /^Europe/ })).toHaveAccessibleName(
      /0 of 1\s*discovered,\s*1 spotted, 0 undiscovered/,
    );
  });

  it('opens on the map in its address', async () => {
    renderApp('/me?map=flags', { auth, progress });
    expect(await screen.findByRole('radio', { name: /^Flags/ })).toBeChecked();
  });

  it('opens one region at a time, and shows a picked country in all three games', async () => {
    const user = userEvent.setup();
    renderApp('/me', { auth, progress });
    const europe = await screen.findByRole('button', { name: /^Europe/ });
    await user.click(europe);
    expect(europe).toHaveAttribute('aria-expanded', 'true');
    const country = screen.getByRole('button', { name: 'Alphaland' });
    await user.click(country);
    expect(country).toHaveAttribute('aria-pressed', 'true');
    expect(slot()).toHaveTextContent(
      'AlphalandCountries discoveredCapitals spottedFlags undiscovered',
    );
    await user.click(screen.getByRole('button', { name: /^Africa/ }));
    expect(europe).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Alphaland' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Spotted 1' })).toHaveTextContent('Betaland');
  });

  it('asks again after an error, with the focus on the heading', async () => {
    const user = userEvent.setup();
    const flaky = vi
      .fn(progress.mine)
      .mockRejectedValueOnce(new ApiError('down', { status: 0, reachedApi: false }));
    renderApp('/me', { auth, progress: { mine: flaky } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Can’t reach the server right now');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(await screen.findByRole('radio', { name: /^Countries/ })).toBeInTheDocument();
  });

  it('shows the player as logged out when the session has ended', async () => {
    const ended = () =>
      Promise.reject(new ApiError('Log in first.', { status: 401, reachedApi: true }));
    renderApp('/me', { auth, progress: { mine: ended } });
    expect(await screen.findByText(/to get a globe of your own/)).toBeInTheDocument();
  });

  it('offers a logged-out player to log in, without asking for a globe', async () => {
    const none = vi.fn(progress.mine);
    renderApp('/me', { progress: { mine: none } });
    await waitFor(() =>
      expect(document.querySelector('main')).toHaveTextContent(
        'Log in or register to get a globe of your own',
      ),
    );
    expect(none).not.toHaveBeenCalled();
  });
});
