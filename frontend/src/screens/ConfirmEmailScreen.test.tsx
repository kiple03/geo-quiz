import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import { renderApp } from '../test/renderApp';
import { postmarkDate } from './motifs/postmarkDate';

const TOKEN = 'b'.repeat(43);

const apiError = (status: number, fieldErrors: Record<string, string>) =>
  new ApiError('Some fields are invalid.', { status, reachedApi: true, fieldErrors });

async function confirm() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Confirm email address' }));
}

describe('ConfirmEmailScreen', () => {
  it('confirms only when asked, then shows the address', async () => {
    const confirmEmail = vi.fn(() => Promise.resolve({ email: 'ann@example.org' }));
    renderApp(`/confirm-email#token=${TOKEN}`, { account: { confirmEmail } });

    await screen.findByRole('button', { name: 'Confirm email address' });
    expect(confirmEmail).not.toHaveBeenCalled();
    await confirm();

    const note = await screen.findByText(/is now your account’s email address/);
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(note).toHaveTextContent('ann@example.org');
    expect(confirmEmail).toHaveBeenCalledWith(TOKEN);
  });

  it('postmarks the envelope with the date once confirmed', async () => {
    renderApp(`/confirm-email#token=${TOKEN}`, {
      account: { confirmEmail: () => Promise.resolve({ email: 'ann@example.org' }) },
    });

    await screen.findByRole('button', { name: 'Confirm email address' });
    const envelope = document.querySelector('.envelope');
    expect(envelope).toHaveAttribute('aria-hidden', 'true');
    expect(envelope?.querySelector('.postmark')).toBeNull();
    await confirm();

    await screen.findByText(/is now your account’s email address/);
    const postmark = envelope?.querySelector('.postmark');
    expect(postmark).toHaveTextContent(postmarkDate(new Date()));
    expect(envelope).toHaveTextContent('ann@example.org');
  });

  it('says when the link has expired or was used', async () => {
    renderApp(`/confirm-email#token=${TOKEN}`, {
      account: {
        confirmEmail: () =>
          Promise.reject(apiError(400, { token: 'has expired or was already used' })),
      },
    });

    await confirm();

    expect(await screen.findByText(/This link has expired or was already used/)).toHaveFocus();
    expect(document.querySelector('.envelope')).toBeNull();
  });

  it('says when another account has the address, and lets the player try again', async () => {
    const confirmEmail = vi
      .fn()
      .mockRejectedValueOnce(apiError(409, { email: 'is on another account' }))
      .mockResolvedValueOnce({ email: 'ann@example.org' });
    renderApp(`/confirm-email#token=${TOKEN}`, { account: { confirmEmail } });

    await confirm();

    const error = await screen.findByText(/already on another account/);
    await act(async () => {});
    expect(error).toHaveFocus();
    await confirm();
    expect(await screen.findByText(/is now your account’s email address/)).toBeInTheDocument();
  });

  it('shows another error above the button', async () => {
    const down = new ApiError('The server is not available right now. Try again later.', {
      status: 503,
      reachedApi: true,
    });
    renderApp(`/confirm-email#token=${TOKEN}`, {
      account: { confirmEmail: () => Promise.reject(down) },
    });

    await confirm();

    expect(
      await screen.findByText('The server is not available right now. Try again later.'),
    ).toBeInTheDocument();
  });

  it('says when the link has no token', async () => {
    renderApp('/confirm-email');

    expect(await screen.findByText(/This link isn’t complete/)).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull();
  });
});
