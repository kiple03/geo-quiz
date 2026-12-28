import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { Statistics } from '../data/statistics';
import { openAccountMenu } from '../test/accountMenu';
import { renderApp } from '../test/renderApp';

const TODAY = Date.UTC(2027, 0, 28) / 86_400_000;

const statistics: Statistics = {
  today: TODAY,
  since: TODAY - 40,
  visitsSince: TODAY - 27,
  players: 1312,
  activePlayers: 47,
  counts: [
    { day: TODAY - 20, what: 'visit', count: 164 },
    { day: TODAY, what: 'visit', count: 12 },
    { day: TODAY - 1, what: 'logged-in:map-click', count: 6 },
    { day: TODAY - 1, what: 'logged-out:map-click', count: 3 },
  ],
};

const player = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const auth = { getSession: () => Promise.resolve({ username: 'Ann', admin: true }) };
const admin = { auth, statistics: { read: () => Promise.resolve(statistics) } };

describe('StatisticsScreen', () => {
  it('shows the last four weeks, with the curve of the visits', async () => {
    renderApp('/statistics', admin);
    expect(await screen.findByRole('heading', { name: 'Statistics' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '4 weeks' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '176 Visits' })).toBeChecked();
    expect(
      screen.getByRole('img', { name: 'Visits from 1 Jan, the most 164, 8 Jan' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^1 312 registered players, 47 of them played in the last 7 days$/),
    ).toBeInTheDocument();
    const [first] = within(screen.getByRole('main')).getAllByRole('listitem');
    expect(first).toHaveTextContent('Find the country9 (6 logged in, 3 logged out)');
  });

  it('follows the period and the figure', async () => {
    const user = userEvent.setup();
    renderApp('/statistics', admin);
    await user.click(await screen.findByRole('radio', { name: '7 days' }));
    expect(screen.getByRole('radio', { name: '12 Visits' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '9 Games finished' }));
    expect(
      screen.getByRole('img', { name: 'Games finished from 22 Jan, the most 9, 27 Jan' }),
    ).toBeInTheDocument();
  });

  it('is in the admin’s menu', async () => {
    const user = userEvent.setup();
    renderApp('/', admin);
    await openAccountMenu(user);
    await user.click(screen.getByRole('link', { name: 'Statistics' }));
    expect(await screen.findByRole('heading', { name: 'Statistics' })).toBeInTheDocument();
  });

  it('is a page that doesn’t exist for every other player, and not in their menu', async () => {
    const user = userEvent.setup();
    const read = vi.fn(admin.statistics.read);
    renderApp('/statistics', { auth: player, statistics: { read } });
    expect(await screen.findByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
    expect(read).not.toHaveBeenCalled();
    await openAccountMenu(user);
    expect(screen.queryByRole('link', { name: 'Statistics' })).toBeNull();
  });

  it('believes the server when it says the account isn’t the admin’s', async () => {
    renderApp('/statistics', { auth });
    expect(await screen.findByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
  });

  it('is the same logged out, without asking', async () => {
    const read = vi.fn(admin.statistics.read);
    renderApp('/statistics', { statistics: { read } });
    expect(await screen.findByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
    expect(read).not.toHaveBeenCalled();
  });

  it('shows the admin as logged out once the session has ended', async () => {
    const read = () => Promise.reject(new ApiError('Log in.', { status: 401, reachedApi: true }));
    renderApp('/statistics', { auth, statistics: { read } });
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('says when the server can’t be reached, and tries again', async () => {
    const user = userEvent.setup();
    const read = vi
      .fn(admin.statistics.read)
      .mockRejectedValueOnce(new ApiError('Down', { status: 0, reachedApi: false }));
    renderApp('/statistics', { auth, statistics: { read } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Can’t reach the server right now.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Statistics' })).toBeInTheDocument();
  });
});
