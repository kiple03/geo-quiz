import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import type { RoundResult } from '../game/engine/types';
import { keepPendingRound, pendingRoundFor } from '../game/pendingRound';
import { renderApp } from '../test/renderApp';

async function fillIn(username: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Username'), username);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Register' }));
}

const keptRound: RoundResult = {
  config: {
    modeId: 'map-click',
    answerMethod: 'click',
    questionCount: 1,
    autoAdvanceMs: null,
    regions: [],
    territories: false,
  },
  answers: [
    {
      question: { targetId: 'AAA' },
      answer: 'AAA',
      correct: true,
      askedAt: 1000,
      answeredAt: 2000,
    },
  ],
  score: 1,
  total: 1,
  startedAt: 1000,
  finishedAt: 3000,
  durationMs: 1000,
};

async function registerAs(username: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Username'), username);
  await user.type(screen.getByLabelText('Password'), 'secret12');
  await user.click(screen.getByRole('button', { name: 'Register' }));
  await screen.findByRole('heading', { level: 1, name: 'Paper Globe' });
}

describe('RegisterScreen', () => {
  // A deleted account's name can be registered again (ADR 0016).
  it('drops a round kept for a deleted account of the same name', async () => {
    keepPendingRound('round-1', keptRound, 'Ann');
    renderApp('/register');

    await registerAs('ann');

    expect(pendingRoundFor(keptRound.config, 'ann')).toBeUndefined();
  });

  it('keeps a round played logged out, to save it for the new account', async () => {
    keepPendingRound('round-1', keptRound);
    renderApp('/register');

    await registerAs('ann');

    expect(pendingRoundFor(keptRound.config, 'ann')?.roundId).toBe('round-1');
  });

  it('shows the rules under each input, linked to it', () => {
    renderApp('/register');
    expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(
      '3 to 20 characters: letters A–Z, digits, _ and -.',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'At least 8 characters. Spaces are allowed.',
    );
  });

  it("grows the player's island from the username as it is typed", async () => {
    const user = userEvent.setup();
    renderApp('/register');
    const island = () => document.querySelector('.register-island');
    expect(island()).toHaveAttribute('aria-hidden', 'true');
    // No name yet: open sea, no coast.
    expect(island()?.querySelector('.island-open-sea')).not.toBeNull();

    await user.type(screen.getByLabelText('Username'), 'Ann');

    await vi.waitFor(() => expect(island()?.querySelector('.island-coast')).not.toBeNull());
    expect(island()?.querySelector('.island-name')).toHaveTextContent('ANN');
    const coast = island()?.querySelector('.island-coast')?.getAttribute('d');

    await user.clear(screen.getByLabelText('Username'));
    await user.type(screen.getByLabelText('Username'), 'bo');
    await vi.waitFor(() => expect(island()?.querySelector('.island-name')).toHaveTextContent('BO'));
    expect(island()?.querySelector('.island-coast')?.getAttribute('d')).not.toBe(coast);

    // The same name, in other letters, gives the same island.
    await user.clear(screen.getByLabelText('Username'));
    await user.type(screen.getByLabelText('Username'), 'ANN');
    await vi.waitFor(() =>
      expect(island()?.querySelector('.island-name')).toHaveTextContent('ANN'),
    );
    expect(island()?.querySelector('.island-coast')?.getAttribute('d')).toBe(coast);
  });

  it('registers, logs in and goes to the menu', async () => {
    const register = vi.fn(() => Promise.resolve({ username: 'Ann' }));
    renderApp('/register', { auth: { register } });
    await fillIn('Ann', 'a long password');

    expect(register).toHaveBeenCalledWith({ username: 'Ann', password: 'a long password' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Paper Globe' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Account' })).toHaveTextContent('Ann');
  });

  it('checks the rules before sending and focuses the first broken one', async () => {
    const register = vi.fn();
    renderApp('/register', { auth: { register } });
    await fillIn('a b', 'short');

    const username = screen.getByLabelText('Username');
    expect(username).toHaveFocus();
    expect(username).toHaveAccessibleDescription(
      'Username must be 3 to 20 characters: letters, digits, _ or -. ' +
        '3 to 20 characters: letters A–Z, digits, _ and -.',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Password must be at least 8 characters long.')).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it('shows a taken username next to its input (409)', async () => {
    const taken = new ApiError('That username is taken.', {
      status: 409,
      reachedApi: true,
      fieldErrors: { username: 'is taken' },
    });
    renderApp('/register', { auth: { register: () => Promise.reject(taken) } });
    await fillIn('ann', 'secret12');

    const username = screen.getByLabelText('Username');
    expect(await screen.findByText('Username is taken.')).toBeInTheDocument();
    expect(username).toHaveFocus();
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid');
  });

  it('shows the field errors the server found (400)', async () => {
    const invalid = new ApiError('Some fields are invalid.', {
      status: 400,
      reachedApi: true,
      fieldErrors: { password: 'must be at most 72 bytes long' },
    });
    renderApp('/register', { auth: { register: () => Promise.reject(invalid) } });
    await fillIn('ann', 'secret12');

    expect(await screen.findByText('Password must be at most 72 bytes long.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(screen.queryByText('Some fields are invalid.')).not.toBeInTheDocument();
  });

  it('says how long to wait after too many registrations (429)', async () => {
    const limited = new ApiError('Too many requests. Wait 12 minutes, then try again.', {
      status: 429,
      reachedApi: true,
    });
    renderApp('/register', { auth: { register: () => Promise.reject(limited) } });
    await fillIn('ann', 'secret12');

    expect(
      await screen.findByText('Too many requests. Wait 12 minutes, then try again.'),
    ).toHaveFocus();
    expect(screen.getByLabelText('Username')).toHaveValue('ann');
  });

  it('says when the server is down, keeping what was typed (503)', async () => {
    const down = new ApiError('The server is not available right now. Try again later.', {
      status: 503,
      reachedApi: true,
    });
    renderApp('/register', { auth: { register: () => Promise.reject(down) } });
    await fillIn('ann', 'secret12');

    expect(
      await screen.findByText('The server is not available right now. Try again later.'),
    ).toHaveFocus();
    expect(screen.getByLabelText('Username')).toHaveValue('ann');
  });
});
