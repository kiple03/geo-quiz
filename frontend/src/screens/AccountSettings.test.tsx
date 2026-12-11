import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AccountDetails } from '../data/account';
import { ApiError } from '../data/api';
import { renderApp } from '../test/renderApp';

/** The email and password sections of the account screen (ADR 0017). */

const loggedIn = () => Promise.resolve({ username: 'Ann' });

const details =
  (patch: Partial<AccountDetails> = {}) =>
  () =>
    Promise.resolve({
      username: 'Ann',
      email: null,
      pendingEmail: null,
      createdAt: Date.parse('2026-10-12T09:00:00Z'),
      roundsSaved: 0,
      ...patch,
    });

const apiError = (status: number, detail: string, fieldErrors?: Record<string, string>) =>
  new ApiError(detail, { status, reachedApi: true, fieldErrors });

const region = (name: string) => screen.getByRole('region', { name });

/** The disclosure that removes the address (or cancels the waiting one), by its summary. */
const disclosure = (name: string) => screen.queryByText(name, { selector: 'summary' });

/** Opens that disclosure, which starts closed, and returns what is inside it. */
async function openDisclosure(user: ReturnType<typeof userEvent.setup>, name: string) {
  const summary = disclosure(name);
  const details = summary?.closest('details');
  if (!summary || !details) throw new Error(`No disclosure "${name}"`);
  expect(details).not.toHaveAttribute('open');
  await user.click(summary);
  expect(details).toHaveAttribute('open');
  return within(details);
}

/** The email entry's button: "Add an address", or "Change address" once there is one. */
const EMAIL_TOGGLE = /^(Add an address|Change address)$/;

/** Opens the email entry's form, which starts closed, and returns the entry. */
async function emailSection() {
  const user = userEvent.setup();
  const section = within(await screen.findByRole('region', { name: 'Email address' }));
  await user.click(await section.findByRole('button', { name: EMAIL_TOGGLE }));
  await section.findByRole('button', { name: 'Send confirmation link' });
  return section;
}

describe('the email section', () => {
  it('says that without an address a password can’t be reset', async () => {
    renderApp('/account', { auth: { getSession: loggedIn } });

    const section = await emailSection();

    expect(section.getByText(/forgotten password can’t be reset/)).toBeInTheDocument();
    expect(section.getByLabelText('Email address')).toHaveAttribute('type', 'email');
    expect(section.getByLabelText('Email address')).toHaveAttribute('autocomplete', 'email');
  });

  it('shows the confirmed address and one waiting for its link', async () => {
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        getAccount: details({ email: 'ann@example.org', pendingEmail: 'new@example.org' }),
      },
    });

    const section = await emailSection();

    expect(section.getByText(/Your email address is/)).toHaveTextContent('ann@example.org');
    expect(section.getByText(/We sent a confirmation link to/)).toHaveTextContent(
      'new@example.org',
    );
    expect(section.getByLabelText('New email address')).toBeInTheDocument();
  });

  it('sends a link with the password, then shows the address as waiting', async () => {
    const user = userEvent.setup();
    const setEmail = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn }, account: { setEmail } });
    const section = await emailSection();

    await user.type(section.getByLabelText('Email address'), ' ann@example.org ');
    await user.type(section.getByLabelText('Your password'), 'secret12');
    await user.click(section.getByRole('button', { name: 'Send confirmation link' }));

    expect(await section.findByText(/We sent a confirmation link to/)).toHaveTextContent(
      'ann@example.org',
    );
    expect(setEmail).toHaveBeenCalledWith('ann@example.org', 'secret12');
    // The form closes, and focus goes back to the entry's button.
    expect(section.queryByLabelText('Email address')).toBeNull();
    await act(async () => {});
    const toggle = section.getByRole('button', { name: 'Change address' });
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Opened again, it is empty, and the waiting address has a cancel form of its own.
    await user.click(toggle);
    expect(section.getByLabelText('Email address')).toHaveValue('');
    expect(disclosure('Cancel the waiting address')).toBeInTheDocument();
  });

  it('checks the address and the password before sending', async () => {
    const user = userEvent.setup();
    const setEmail = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn }, account: { setEmail } });
    const section = await emailSection();

    await user.type(section.getByLabelText('Email address'), 'ann@localhost');
    await user.click(section.getByRole('button', { name: 'Send confirmation link' }));

    await act(async () => {});
    const email = section.getByLabelText('Email address');
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription('Email address is not an email address.');
    expect(section.getByLabelText('Your password')).toHaveAccessibleDescription(
      'Password is required.',
    );
    expect(setEmail).not.toHaveBeenCalled();
  });

  it('shows a wrong password on its field', async () => {
    const user = userEvent.setup();
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        setEmail: () =>
          Promise.reject(apiError(400, 'Some fields are invalid.', { password: 'is wrong' })),
      },
    });
    const section = await emailSection();

    await user.type(section.getByLabelText('Email address'), 'ann@example.org');
    await user.type(section.getByLabelText('Your password'), 'wrong one');
    await user.click(section.getByRole('button', { name: 'Send confirmation link' }));

    expect(await section.findByText('Password is wrong.')).toBeInTheDocument();
    await act(async () => {});
    expect(section.getByLabelText('Your password')).toHaveFocus();
  });

  it('shows a refusal above the form', async () => {
    const user = userEvent.setup();
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        setEmail: () =>
          Promise.reject(apiError(429, 'Too many requests. Wait 20 minutes, then try again.')),
      },
    });
    const section = await emailSection();

    await user.type(section.getByLabelText('Email address'), 'ann@example.org');
    await user.type(section.getByLabelText('Your password'), 'secret12');
    await user.click(section.getByRole('button', { name: 'Send confirmation link' }));

    const error = await section.findByText(/Too many requests/);
    await act(async () => {});
    expect(error).toHaveFocus();
  });

  it('removes the confirmed address with the password', async () => {
    const user = userEvent.setup();
    const removeEmail = vi.fn(() => Promise.resolve());
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: { getAccount: details({ email: 'ann@example.org' }), removeEmail },
    });
    await emailSection();
    const remove = await openDisclosure(user, 'Remove email address');

    await user.type(remove.getByLabelText('Your password'), 'secret12');
    await user.click(remove.getByRole('button', { name: 'Remove email address' }));

    const section = within(region('Email address'));
    const note = await section.findByText('Your email address was removed.');
    await act(async () => {});
    // The form that had focus is gone; focus goes to the note.
    expect(note).toHaveFocus();
    expect(section.getByText(/forgotten password can’t be reset/)).toBeInTheDocument();
    expect(disclosure('Remove email address')).toBeNull();
    expect(removeEmail).toHaveBeenCalledWith('secret12');
  });

  it('cancels an address waiting for confirmation', async () => {
    const user = userEvent.setup();
    const removeEmail = vi.fn(() => Promise.resolve());
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: { getAccount: details({ pendingEmail: 'ann@example.org' }), removeEmail },
    });
    await emailSection();
    expect(disclosure('Remove email address')).toBeNull();
    const cancel = await openDisclosure(user, 'Cancel the waiting address');

    await user.type(cancel.getByLabelText('Your password'), 'secret12');
    await user.click(cancel.getByRole('button', { name: 'Cancel the waiting address' }));

    const section = within(region('Email address'));
    const note = await section.findByText(/The waiting address was cancelled/);
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(section.queryByText(/We sent a confirmation link/)).toBeNull();
    expect(removeEmail).toHaveBeenCalledWith('secret12');
  });

  it('offers to try again when the account can’t be loaded', async () => {
    const user = userEvent.setup();
    const getAccount = vi
      .fn()
      .mockRejectedValueOnce(apiError(503, 'The server is not available right now.'))
      .mockImplementation(details({ email: 'ann@example.org' }));
    renderApp('/account', { auth: { getSession: loggedIn }, account: { getAccount } });
    const section = within(await screen.findByRole('region', { name: 'Email address' }));

    await user.click(await section.findByRole('button', { name: 'Try again' }));

    expect(await section.findByText(/Your email address is/)).toHaveTextContent('ann@example.org');
  });

  it('shows the player as logged out when the session ended', async () => {
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: { getAccount: () => Promise.reject(apiError(401, 'Log in first.')) },
    });

    const prompt = await screen.findByText(/to see your account/);
    await act(async () => {});
    expect(prompt).toHaveFocus();
  });
});

describe('the password section', () => {
  async function change(current: string, next: string) {
    const user = userEvent.setup();
    const section = within(await screen.findByRole('region', { name: 'Password' }));
    await user.click(section.getByRole('button', { name: 'Change password' }));
    if (current) await user.type(section.getByLabelText('Current password'), current);
    if (next) await user.type(section.getByLabelText('New password'), next);
    await user.click(section.getByRole('button', { name: 'Save new password' }));
    return section;
  }

  it('changes the password and says other devices were logged out', async () => {
    const changePassword = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn }, account: { changePassword } });

    const section = await change('secret12', 'battery staple');

    expect(
      await section.findByText('Your password was changed. Other devices were logged out.'),
    ).toBeInTheDocument();
    expect(changePassword).toHaveBeenCalledWith('secret12', 'battery staple');
    // The form closes, and focus goes back to the entry's button.
    expect(section.queryByLabelText('Current password')).toBeNull();
    await act(async () => {});
    expect(section.getByRole('button', { name: 'Change password' })).toHaveFocus();
    // Still logged in.
    expect(screen.getByRole('button', { name: 'Ann, account menu' })).toBeInTheDocument();
  });

  it('shows that a new password cancelled the address waiting for confirmation', async () => {
    // The server cancels it: whoever knew the old password may have asked for it.
    const getAccount = vi
      .fn()
      .mockImplementationOnce(details({ pendingEmail: 'ann@example.org' }))
      .mockImplementation(details());
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: { getAccount, changePassword: () => Promise.resolve() },
    });
    const email = within(await screen.findByRole('region', { name: 'Email address' }));
    await email.findByText(/We sent a confirmation link to/);

    await change('secret12', 'battery staple');

    expect(await email.findByText(/Your new password cancelled the address/)).toBeInTheDocument();
    expect(email.queryByText(/We sent a confirmation link to/)).toBeNull();
    expect(getAccount).toHaveBeenCalledTimes(2);
  });

  it('checks the new password before sending', async () => {
    const changePassword = vi.fn(() => Promise.resolve());
    renderApp('/account', { auth: { getSession: loggedIn }, account: { changePassword } });

    const section = await change('', 'short');

    await act(async () => {});
    expect(section.getByLabelText('Current password')).toHaveFocus();
    expect(section.getByLabelText('New password')).toHaveAccessibleDescription(
      expect.stringContaining('New password must be at least 8 characters long.'),
    );
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('shows a wrong current password on its field', async () => {
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        changePassword: () =>
          Promise.reject(
            apiError(400, 'Some fields are invalid.', { currentPassword: 'is wrong' }),
          ),
      },
    });

    const section = await change('wrong one', 'battery staple');

    expect(await section.findByText('Current password is wrong.')).toBeInTheDocument();
    await act(async () => {});
    expect(section.getByLabelText('Current password')).toHaveFocus();
  });

  it('stays open while saving, so its answer is never lost', async () => {
    let answer: (error: unknown) => void = () => {};
    renderApp('/account', {
      auth: { getSession: loggedIn },
      account: {
        changePassword: () =>
          new Promise<void>((_, reject) => {
            answer = reject;
          }),
      },
    });
    const user = userEvent.setup();
    const section = await change('wrong one', 'battery staple');
    const deleteButton = screen.getByRole('button', { name: 'Delete account…' });
    expect(deleteButton).toHaveAttribute('aria-disabled', 'true');

    // Another entry's button, or its own, does nothing until the answer is in.
    await user.click(deleteButton);
    await user.click(section.getByRole('button', { name: 'Change password' }));
    expect(deleteButton).toHaveAttribute('aria-expanded', 'false');
    expect(section.getByLabelText('Current password')).toBeInTheDocument();

    await act(async () => {
      answer(apiError(400, 'Some fields are invalid.', { currentPassword: 'is wrong' }));
    });
    expect(await section.findByText('Current password is wrong.')).toBeInTheDocument();
    expect(deleteButton).not.toHaveAttribute('aria-disabled');
  });
});
