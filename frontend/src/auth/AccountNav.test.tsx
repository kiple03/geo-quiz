import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import { renderApp } from '../test/renderApp';

const loggedIn = () => Promise.resolve({ username: 'Ann' });
const account = () => screen.findByRole('navigation', { name: 'Account' });

describe('AccountNav', () => {
  it('shows nothing while the session loads, so the header does not flicker', () => {
    renderApp('/', { auth: { getSession: () => new Promise(() => {}) } });
    expect(screen.queryByRole('navigation', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('offers "Log in" and "Register" to a player who is not logged in', async () => {
    renderApp('/');
    const nav = await account();
    expect(within(nav).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(within(nav).getByRole('link', { name: 'Register' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(nav).queryByRole('link', { name: 'My scores' })).not.toBeInTheDocument();
  });

  it('shows the username, linking to the account, and "Log out" to a logged-in player', async () => {
    renderApp('/', { auth: { getSession: loggedIn } });
    const nav = await account();
    expect(within(nav).getByRole('link', { name: 'Ann, your account' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(within(nav).getByRole('link', { name: 'My scores' })).toHaveAttribute('href', '/scores');
    expect(within(nav).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('hides the account links when the API cannot be reached, and the game still works', async () => {
    const unreachable = new ApiError("Can't reach the server", { status: 0, reachedApi: false });
    const getSession = vi.fn(() => Promise.reject(unreachable));
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession } });

    await vi.waitFor(() => expect(getSession).toHaveBeenCalledOnce());
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    expect(await screen.findByRole('heading', { name: /find the country/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('asks again when the player returns to the tab, so links appear once the API is up', async () => {
    const unreachable = new ApiError("Can't reach the server", { status: 0, reachedApi: false });
    const getSession = vi
      .fn()
      .mockRejectedValueOnce(unreachable)
      .mockRejectedValueOnce(unreachable)
      .mockResolvedValue(null);
    renderApp('/', { auth: { getSession } });
    await vi.waitFor(() => expect(getSession).toHaveBeenCalledTimes(1));
    await act(async () => {}); // the failure settles: now `unavailable`, listening

    fireEvent.focus(window); // still down
    await vi.waitFor(() => expect(getSession).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.queryByRole('navigation', { name: 'Account' })).not.toBeInTheDocument();

    fireEvent(document, new Event('visibilitychange')); // up now
    expect(within(await account()).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    // findBy* resolves once the links are in the DOM, which can be before React's effect
    // cleanup has removed the focus listener; let the effects run first.
    await act(async () => {});

    fireEvent.focus(window); // known now: no more asking
    expect(getSession).toHaveBeenCalledTimes(3);
  });

  it('says it is busy while logging out', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout: () => new Promise(() => {}) } });
    await user.click(within(await account()).getByRole('button', { name: 'Log out' }));

    expect(screen.getByRole('button', { name: 'Logging out…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('Logging out…', { selector: '[aria-live]' })).toBeInTheDocument();
  });

  it('logs out, then focuses "Log in"', async () => {
    const logout = vi.fn(() => Promise.resolve());
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout } });

    await user.click(within(await account()).getByRole('button', { name: 'Log out' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveFocus();
  });

  it('says so when logging out fails, and stays logged in', async () => {
    const down = new ApiError('Down', { status: 503, reachedApi: true });
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout: () => Promise.reject(down) } });

    await user.click(within(await account()).getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log out');
    expect(await account()).toHaveTextContent('Ann');
  });
});
