import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import type { AccountApi } from '../data/account';
import { AccountApiContext } from '../data/accountContext';
import { ApiError } from '../data/api';
import { fakeAccountApi, fakeAuthApi } from '../test/fixtures';
import { renderApp } from '../test/renderApp';
import ResetPasswordScreen from './ResetPasswordScreen';

const TOKEN = 'a'.repeat(43);

const badLink = new ApiError('Some fields are invalid.', {
  status: 400,
  reachedApi: true,
  fieldErrors: { token: 'has expired or was already used' },
});

function ShowLocation() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search + location.hash}</p>;
}

/** The screen alone, with the address bar shown. */
function renderScreen(path: string, account: Partial<AccountApi> = {}) {
  return render(
    <AuthProvider api={fakeAuthApi()}>
      <AccountApiContext value={{ ...fakeAccountApi(), ...account }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/reset-password" element={<ResetPasswordScreen />} />
          </Routes>
          <ShowLocation />
        </MemoryRouter>
      </AccountApiContext>
    </AuthProvider>,
  );
}

async function setPassword(password: string) {
  const user = userEvent.setup();
  if (password) await user.type(await screen.findByLabelText('New password'), password);
  await user.click(screen.getByRole('button', { name: 'Set new password' }));
}

describe('ResetPasswordScreen', () => {
  it('takes the token out of the address bar and still uses it', async () => {
    const resetPassword = vi.fn(() => Promise.resolve({ username: 'Ann' }));
    renderScreen(`/reset-password?x=1#token=${TOKEN}`, { resetPassword });

    await act(async () => {});
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/reset-password\?x=1$/);

    await setPassword('battery staple');
    expect(resetPassword).toHaveBeenCalledWith(TOKEN, 'battery staple');
  });

  it('goes to the login screen with the username and a note, logged out', async () => {
    renderApp(`/reset-password#token=${TOKEN}`, {
      account: { resetPassword: () => Promise.resolve({ username: 'Ann' }) },
    });

    await setPassword('battery staple');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    const note = screen.getByText('Your password was changed. Log in with your new password.');
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(screen.getByLabelText('Username')).toHaveValue('Ann');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('logs out this browser if it was logged in as that account', async () => {
    renderApp(`/reset-password#token=${TOKEN}`, {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      account: { resetPassword: () => Promise.resolve({ username: 'ann' }) },
    });

    await setPassword('battery staple');

    expect(await screen.findByLabelText('Username')).toHaveValue('ann');
    expect(screen.queryByRole('link', { name: 'Ann, your account' })).not.toBeInTheDocument();
  });

  it('checks the new password before sending it', async () => {
    const resetPassword = vi.fn(() => Promise.resolve({ username: 'Ann' }));
    renderApp(`/reset-password#token=${TOKEN}`, { account: { resetPassword } });

    await setPassword('short');

    await act(async () => {});
    const input = screen.getByLabelText('New password');
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(
      expect.stringContaining('Password must be at least 8 characters long.'),
    );
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('says when the link has expired or was used, and offers a new one', async () => {
    renderApp(`/reset-password#token=${TOKEN}`, {
      account: { resetPassword: () => Promise.reject(badLink) },
    });

    await setPassword('battery staple');

    const note = await screen.findByText(/This link has expired or was already used/);
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('says when the link has no token, e.g. after a reload', async () => {
    renderApp('/reset-password');

    expect(await screen.findByText(/This link isn’t complete/)).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });
});
