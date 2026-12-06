import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import { renderApp } from '../test/renderApp';

describe('ForgotPasswordScreen', () => {
  it('is linked from the login screen', async () => {
    const user = userEvent.setup();
    renderApp('/login');

    await user.click(await screen.findByRole('link', { name: 'Forgot your password?' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Forgot your password?' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Only accounts with a confirmed email address/)).toBeInTheDocument();
  });

  it('sends the name and says the same thing whatever the server found', async () => {
    const user = userEvent.setup();
    const requestPasswordReset = vi.fn(() => Promise.resolve());
    renderApp('/forgot-password', { account: { requestPasswordReset } });

    await user.type(await screen.findByLabelText('Username or email address'), '  ann  ');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    const note = await screen.findByText(/If that account has a confirmed email address/);
    await act(async () => {});
    expect(note).toHaveFocus();
    expect(note).toHaveTextContent('It works for 30 minutes');
    expect(requestPasswordReset).toHaveBeenCalledWith('ann');
    expect(screen.queryByRole('button', { name: 'Send reset link' })).not.toBeInTheDocument();
  });

  it('lets the bottle drift off once the link is asked for', async () => {
    const user = userEvent.setup();
    renderApp('/forgot-password');
    const sea = document.querySelector('.bottle-sea');
    expect(sea).toHaveAttribute('aria-hidden', 'true');
    const bottle = document.querySelector<SVGGElement>('.bottle');
    expect(document.querySelector('.bottle-cork')).toBeNull();

    await user.type(await screen.findByLabelText('Username or email address'), 'ann');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await screen.findByText(/If that account has a confirmed email address/);
    expect(document.querySelector('.bottle-cork')).not.toBeNull();
    // Animations are off in jsdom: it is gone at once.
    expect(bottle?.style.visibility).toBe('hidden');
  });

  it('needs a name or address', async () => {
    const user = userEvent.setup();
    const requestPasswordReset = vi.fn(() => Promise.resolve());
    renderApp('/forgot-password', { account: { requestPasswordReset } });

    await user.click(await screen.findByRole('button', { name: 'Send reset link' }));

    await act(async () => {});
    const input = screen.getByLabelText('Username or email address');
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription('Username or email address is required.');
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('shows a refusal above the form', async () => {
    const user = userEvent.setup();
    const tooMany = new ApiError('Too many requests. Wait 5 minutes, then try again.', {
      status: 429,
      reachedApi: true,
    });
    renderApp('/forgot-password', {
      account: { requestPasswordReset: () => Promise.reject(tooMany) },
    });

    await user.type(await screen.findByLabelText('Username or email address'), 'ann');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    const error = await screen.findByText('Too many requests. Wait 5 minutes, then try again.');
    await act(async () => {});
    expect(error).toHaveFocus();
  });
});
