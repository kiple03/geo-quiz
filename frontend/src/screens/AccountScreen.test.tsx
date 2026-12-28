import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { ApiError } from '../data/api';
import { keepLetter } from '../game/letters/keptLetters';
import { keepPendingRound } from '../game/pendingRound';
import type { RoundResult } from '../game/engine/types';
import { openAccountMenu } from '../test/accountMenu';
import { GameDataProvider } from '../data/GameDataProvider';
import { fakeAuthApi, fixtureLoaders } from '../test/fixtures';
import { renderApp } from '../test/renderApp';
import { ACCOUNT_DELETED } from './accountDeleted';
import { dateFormat } from './format';
import MainMenu from './MainMenu';

const loggedIn = () => Promise.resolve({ username: 'Ann' });

const apiError = (status: number, detail: string, fieldErrors?: Record<string, string>) =>
  new ApiError(detail, { status, reachedApi: true, fieldErrors });

const account = () => screen.getByRole('navigation', { name: 'Account' });

/** The deletion's password field: the email section has a "Your password" field too. */
const deletePassword = () =>
  within(screen.getByRole('region', { name: 'Delete account' })).getByLabelText('Your password');

/** Opens the restricted area's form, which starts closed, and returns its password field. */
async function openDelete(user: ReturnType<typeof userEvent.setup>) {
  const region = within(await screen.findByRole('region', { name: 'Delete account' }));
  await user.click(region.getByRole('button', { name: 'Delete account…' }));
  return region.getByLabelText('Your password');
}

async function deleteWith(password: string, confirm = 'Ann') {
  const user = userEvent.setup();
  const input = await openDelete(user);
  if (password) await user.type(input, password);
  if (confirm) await user.type(screen.getByLabelText('Type your username to confirm'), confirm);
  await user.click(screen.getByRole('button', { name: 'Delete my account' }));
  return user;
}

describe('AccountScreen', () => {
  it('is reached from the username in the header', async () => {
    const user = userEvent.setup();
    renderApp('/', { auth: { getSession: loggedIn } });

    await openAccountMenu(user);
    await user.click(screen.getByRole('link', { name: 'Account' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    // Shown as the name with the player's mark; read as a sentence.
    expect(screen.getByText(/You are logged in as/).closest('p')).toHaveTextContent(
      'You are logged in as Ann',
    );
    // Every form starts closed.
    expect(screen.queryByLabelText('Your password')).toBeNull();
    await openDelete(user);
    expect(screen.getByRole('region', { name: 'Delete account' })).toHaveTextContent(
      /can’t be undone/,
    );
    expect(deletePassword()).toHaveAttribute('autocomplete', 'current-password');
  });

  it('says since when the player has been on the map, and how many rounds they saved', async () => {
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        getAccount: () =>
          Promise.resolve({
            username: 'Ann',
            email: null,
            pendingEmail: null,
            createdAt: Date.parse('2026-10-12T09:00:00Z'),
            roundsSaved: 1,
          }),
      },
    });

    expect(await screen.findByText(/On the map since/)).toHaveTextContent(
      `On the map since ${dateFormat.format(Date.parse('2026-10-12T09:00:00Z'))} · 1 round saved`,
    );
  });

  it('opens one form at a time, with focus on its first field', async () => {
    const user = userEvent.setup();
    renderApp('/account', { auth: { getSession: loggedIn } });
    const email = await screen.findByRole('button', { name: 'Add an address' });
    const password = screen.getByRole('button', { name: 'Change password' });

    await user.click(email);
    expect(email).toHaveAttribute('aria-expanded', 'true');
    expect(email).toHaveAttribute('aria-controls');
    expect(screen.getByLabelText('Email address', { selector: 'input' })).toHaveFocus();

    await user.click(password);
    expect(email).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Email address', { selector: 'input' })).toBeNull();
    expect(screen.getByLabelText('Current password')).toHaveFocus();

    // Its button closes it again.
    await user.click(password);
    expect(password).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Current password')).toBeNull();
  });

  it('offers a logged-out player to log in, and comes back here', async () => {
    const user = userEvent.setup();
    renderApp('/account');

    await user.click(await within(screen.getByRole('main')).findByRole('link', { name: 'Log in' }));
    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(await openDelete(user)).toBeInTheDocument();
  });

  it('says so when the server cannot be reached', async () => {
    const unreachable = new ApiError("Can't reach the server", { status: 0, reachedApi: false });
    renderApp('/account', { auth: { getSession: () => Promise.reject(unreachable) } });

    expect(await screen.findByText(/your account can’t be shown/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Your password')).not.toBeInTheDocument();
  });

  it('asks for the password before sending anything', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn, deleteAccount } });

    await deleteWith('');

    await act(async () => {});
    const input = deletePassword();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Password is required.');
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('asks for the username typed again, which a password manager does not fill in', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn, deleteAccount } });

    await deleteWith('secret12', 'Bob');

    await act(async () => {});
    const confirm = screen.getByLabelText('Type your username to confirm');
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAttribute('aria-invalid', 'true');
    expect(confirm).toHaveAccessibleDescription('That is not your username.');
    expect(confirm).toHaveAttribute('autocomplete', 'off');
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('accepts the username in any case, with stray spaces', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn, deleteAccount } });

    await deleteWith('secret12', ' aNN ');

    expect(await screen.findByText('Your account was deleted.')).toBeInTheDocument();
    expect(deleteAccount).toHaveBeenCalledOnce();
  });

  it('deletes the account, logs out and says so on the menu', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn, deleteAccount } });

    await deleteWith('secret 12');

    expect(deleteAccount).toHaveBeenCalledWith('secret 12');
    const note = await screen.findByText('Your account was deleted.');
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
    expect(within(account()).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('forgets a round kept for the player to save', async () => {
    keepPendingRound('round-1', {} as RoundResult, 'Ann');
    sessionStorage.setItem('geo-quiz.cityRound', '{}');
    keepLetter('S', 7, 'Ann');
    renderApp('/account', { auth: { getSession: loggedIn } });

    await deleteWith('secret12');

    await screen.findByText('Your account was deleted.');
    expect(sessionStorage.getItem('geo-quiz.pendingRound')).toBeNull();
    expect(sessionStorage.getItem('geo-quiz.cityRound')).toBeNull();
    expect(localStorage.getItem('geo-quiz.letters')).toBeNull();
  });

  it('shows a wrong password on the field, and keeps the player logged in', async () => {
    const wrong = apiError(400, 'Some fields are invalid.', { password: 'is wrong' });
    renderApp('/account', {
      auth: { getSession: loggedIn, deleteAccount: () => Promise.reject(wrong) },
    });

    await deleteWith('nope-nope');

    const input = deletePassword();
    await vi.waitFor(() => expect(input).toHaveAccessibleDescription('Password is wrong.'));
    await act(async () => {});
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Delete my account' })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(
      within(account()).getByRole('button', { name: 'Ann, account menu' }),
    ).toBeInTheDocument();
  });

  it('shows a rate limit above the form and moves focus there', async () => {
    const limited = apiError(429, 'Too many requests. Wait 40 minutes, then try again.');
    renderApp('/account', {
      auth: { getSession: loggedIn, deleteAccount: () => Promise.reject(limited) },
    });

    await deleteWith('secret12');

    const error = await screen.findByText('Too many requests. Wait 40 minutes, then try again.');
    await act(async () => {});
    expect(error).toHaveFocus();
  });

  it('shows the player as logged out when the session has ended', async () => {
    renderApp('/account', {
      auth: {
        getSession: loggedIn,
        deleteAccount: () => Promise.reject(apiError(401, 'Log in first.')),
      },
    });

    await deleteWith('secret12');

    const prompt = await screen.findByText(/to see your account/);
    await act(async () => {});
    // The form is gone: focus goes to what replaced it, not to the page.
    expect(prompt).toHaveFocus();
    expect(within(account()).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('says it is busy while deleting, and sends only once', async () => {
    const deleteAccount = vi.fn(() => new Promise<void>(() => {}));
    renderApp('/account', { auth: { getSession: loggedIn, deleteAccount } });

    const user = await deleteWith('secret12');
    const button = screen.getByRole('button', { name: 'Deleting…' });
    await user.click(button);
    await act(async () => {});

    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Deleting your account…')).toBeInTheDocument();
    expect(deleteAccount).toHaveBeenCalledOnce();
  });
});

describe('MainMenu', () => {
  it('has no account note on a normal visit', async () => {
    renderApp('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Paper Globe' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Your account was deleted.')).not.toBeInTheDocument();
  });

  it('shows the note once: it is taken out of the history entry', async () => {
    function HistoryState() {
      return <output data-testid="history-state">{JSON.stringify(useLocation().state)}</output>;
    }
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: ACCOUNT_DELETED }]}>
        {/* The home tiles ask who is logged in, for their bests; the region book needs the map. */}
        <AuthProvider api={fakeAuthApi()}>
          <GameDataProvider loaders={fixtureLoaders}>
            <MainMenu />
          </GameDataProvider>
        </AuthProvider>
        <HistoryState />
      </MemoryRouter>,
    );

    expect(screen.getByText('Your account was deleted.')).toBeInTheDocument();
    await act(async () => {});
    // A reload or "Back" to this entry shows no note again.
    expect(screen.getByTestId('history-state')).toHaveTextContent('null');
    expect(screen.getByText('Your account was deleted.')).toHaveFocus();
  });
});
