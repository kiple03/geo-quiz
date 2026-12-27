import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import { findAccountMenuButton, logOutFromHeader, openAccountMenu } from '../test/accountMenu';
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
    expect(within(nav).queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('marks "Log in" or "Register" as the current page', async () => {
    renderApp('/register');
    const nav = await account();
    expect(within(nav).getByRole('link', { name: 'Register' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Log in' })).not.toHaveAttribute('aria-current');
  });

  it('shows a logged-in player their name, which opens a menu', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const nav = await account();
    const name = within(nav).getByRole('button', { name: 'Ann, account menu' });
    expect(name).toHaveAttribute('aria-expanded', 'false');
    // Their island marks the name, hidden from screen readers.
    expect(name.querySelector('.island-mark')).toHaveAttribute('aria-hidden', 'true');
    await vi.waitFor(() => expect(name.querySelector('.island-mark path')).not.toBeNull());
    expect(within(nav).queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();

    await user.click(name);
    expect(name).toHaveAttribute('aria-expanded', 'true');
    expect(name).toHaveFocus();
    const list = document.getElementById(name.getAttribute('aria-controls')!)!;
    expect(list).toBeVisible();
    expect(within(list).getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account');
    expect(within(list).getByRole('button', { name: 'Log out' })).toBeInTheDocument();

    await user.click(name);
    expect(name).toHaveAttribute('aria-expanded', 'false');
    expect(list).not.toBeVisible();
  });

  it('closes the menu with Escape and puts focus back on the name', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    await user.tab();
    expect(screen.getByRole('link', { name: 'Account' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(name).toHaveAttribute('aria-expanded', 'false');
    expect(name).toHaveFocus();
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('goes to a page picked in the menu, closes it and keeps focus on the name', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    await user.click(screen.getByRole('link', { name: 'Account' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(name).toHaveAttribute('aria-expanded', 'false');
    expect(name).toHaveFocus();
  });

  it('closes the menu at a click outside it', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    await user.click(screen.getByRole('main'));
    expect(name).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the menu when focus moves out of it', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    await user.tab(); // Account
    await user.tab(); // Log out
    expect(name).toHaveAttribute('aria-expanded', 'true');
    await user.tab(); // out of the header
    expect(name).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks the name and the menu item on the account page', async () => {
    const user = userEvent.setup();
    renderApp('/account', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    expect(name).toHaveClass('is-current');
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('aria-current', 'page');
  });

  it.each(['/', '/me', '/scores/capital'])('does not mark the name on %s', async (path) => {
    renderApp(path, { auth: { getSession: loggedIn } });
    expect(await findAccountMenuButton()).not.toHaveClass('is-current');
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
    await logOutFromHeader(user);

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

    await logOutFromHeader(user);
    expect(logout).toHaveBeenCalledOnce();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveFocus();
  });

  it('says so when logging out fails, and stays logged in', async () => {
    const down = new ApiError('Down', { status: 503, reachedApi: true });
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout: () => Promise.reject(down) } });

    await logOutFromHeader(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not log out');
    expect(await findAccountMenuButton()).toBeInTheDocument();
  });

  it('shows a failed logout in the menu, also when the player closed it meanwhile', async () => {
    let fail: (error: unknown) => void = () => {};
    const logout = () => new Promise<void>((_, reject) => (fail = reject));
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout } });
    const name = await openAccountMenu(user);
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    await user.click(screen.getByRole('main'));
    expect(name).toHaveAttribute('aria-expanded', 'false');

    await act(async () => fail(new ApiError('Down', { status: 503, reachedApi: true })));
    expect(name).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not log out');
    expect(screen.getByRole('alert')).toBeVisible();
  });

  it('closes the menu with Escape also when focus is on the page', async () => {
    // Safari doesn't focus a clicked button: focus stays on the page.
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    name.blur();
    expect(document.body).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(name).toHaveAttribute('aria-expanded', 'false');
    expect(name).toHaveFocus();
  });

  it('only closes the menu with a click on the page, without acting there too', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    const game = screen.getByRole('link', { name: /find the country/i });

    await user.click(game);
    expect(name).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();

    await user.click(game); // the menu is closed: an ordinary click
    expect(await screen.findByRole('heading', { name: /find the country/i })).toBeInTheDocument();
  });

  it('stays open when a page is opened in a new tab with a modifier click', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    await user.keyboard('[ControlLeft>]');
    await user.click(screen.getByRole('link', { name: 'Account' }));
    await user.keyboard('[/ControlLeft]');
    expect(name).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows a long name in full as the name’s title', async () => {
    renderApp('/', {
      auth: { getSession: () => Promise.resolve({ username: 'a_very_long_name_20' }) },
    });
    const name = await findAccountMenuButton('a_very_long_name_20');
    expect(within(name).getByText('a_very_long_name_20')).toHaveAttribute(
      'title',
      'a_very_long_name_20',
    );
    // Not on the button: screen readers would hear the name again as its description.
    expect(name).not.toHaveAttribute('title');
    expect(name).toHaveAccessibleDescription('');
  });

  it.each([
    ['a drag that ends elsewhere', (main: Element) => fireEvent.pointerUp(main.parentElement!)],
    ['a touch that becomes a scroll', (main: Element) => fireEvent.pointerCancel(main)],
  ])('lets a later keyboard click work after %s closed the menu', async (_, end) => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });
    const name = await openAccountMenu(user);
    const main = screen.getByRole('main');

    // The gesture closes the menu but ends with no click.
    await act(async () => {
      fireEvent.pointerDown(main);
      end(main);
    });
    expect(name).toHaveAttribute('aria-expanded', 'false');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

    screen.getByRole('link', { name: /find the country/i }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: /find the country/i })).toBeInTheDocument();
  });

  it('focuses "Log in" when the session ends while focus is in the menu', async () => {
    let expire: (error: unknown) => void = () => {};
    const listMine = vi.fn(() => new Promise<never>((_, reject) => (expire = reject)));
    const user = userEvent.setup();
    renderApp('/scores', { auth: { getSession: loggedIn }, rounds: { listMine } });
    await openAccountMenu(user);
    await user.tab();
    expect(screen.getByRole('link', { name: 'Account' })).toHaveFocus();
    // The menu can be there before the page has asked for the rounds.
    await waitFor(() => expect(listMine).toHaveBeenCalled());

    await act(async () => expire(new ApiError('Log in first.', { status: 401, reachedApi: true })));
    expect(within(await account()).getByRole('link', { name: 'Log in' })).toHaveFocus();
  });

  it('leaves focus alone when the session ends while focus is elsewhere', async () => {
    let expire: (error: unknown) => void = () => {};
    const listMine = vi.fn(() => new Promise<never>((_, reject) => (expire = reject)));
    renderApp('/scores', { auth: { getSession: loggedIn }, rounds: { listMine } });
    await findAccountMenuButton();
    // The menu can be there before the page has asked for the rounds.
    await waitFor(() => expect(listMine).toHaveBeenCalled());

    await act(async () => expire(new ApiError('Log in first.', { status: 401, reachedApi: true })));
    expect(within(await account()).getByRole('link', { name: 'Log in' })).not.toHaveFocus();
  });

  it('lets the next click on the page work after logging out from the menu', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn, logout: () => Promise.resolve() } });
    await logOutFromHeader(user);
    await within(await account()).findByRole('link', { name: 'Log in' });

    await user.click(screen.getByRole('link', { name: /find the country/i }));
    expect(await screen.findByRole('heading', { name: /find the country/i })).toBeInTheDocument();
  });
});
