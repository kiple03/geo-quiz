import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { useAuth } from '../auth/authContext';
import { ApiError } from '../data/api';
import type { AuthApi, SessionUser } from '../data/auth';
import type { RoundsApi } from '../data/rounds';
import { RoundsApiContext } from '../data/roundsContext';
import type { LeaderboardsApi } from '../data/leaderboards';
import { LeaderboardsApiContext } from '../data/leaderboardsContext';
import { heldCall } from '../test/heldCall';
import { fakeAuthApi, fakeLeaderboardsApi, fakeRoundsApi } from '../test/fixtures';
import type { RoundResult } from './engine/types';
import { startRound } from './engine/round';
import { keepPendingRound, keepPlayingRound, pendingRoundFor, waitingRound } from './pendingRound';
import RoundSaveNote from './RoundSaveNote';

const result: RoundResult = {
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

/** The round kept for saving after logging in, if any (its id). */
const keptId = (username = 'Ann') => pendingRoundFor(result.config, username)?.roundId;

const ann = { username: 'Ann' };
const loggedIn: Partial<AuthApi> = { getSession: () => Promise.resolve(ann) };

const apiError = (status: number, reachedApi = true) =>
  new ApiError('failed', { status, reachedApi });

/** Mounts its children once the session is known, like a round that ends after it loaded. */
function AfterSession({ children }: { children: ReactNode }) {
  return useAuth().state.status === 'loading' ? null : children;
}

/** Shows the auth state and offers "Log out", like the header. */
function AuthProbe() {
  const { state, logout } = useAuth();
  return (
    <>
      <output aria-label="auth state">{state.status}</output>
      <button type="button" onClick={() => void logout()}>
        Log out
      </button>
    </>
  );
}

function renderNote({
  auth,
  rounds,
  strict = false,
}: { auth?: Partial<AuthApi>; rounds?: Partial<RoundsApi>; strict?: boolean } = {}) {
  const save = vi.fn(rounds?.save ?? fakeRoundsApi().save);
  const tree: ReactNode = (
    <AuthProvider api={{ ...fakeAuthApi(), ...auth }}>
      <RoundsApiContext value={{ ...fakeRoundsApi(), ...rounds, save }}>
        <MemoryRouter>
          {strict ? (
            <AfterSession>
              <RoundSaveNote roundId="round-1" result={result} />
            </AfterSession>
          ) : (
            <RoundSaveNote roundId="round-1" result={result} />
          )}
          <AuthProbe />
        </MemoryRouter>
      </RoundsApiContext>
    </AuthProvider>
  );
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { save, note: () => document.querySelector('.results-save') as HTMLElement };
}

describe('RoundSaveNote', () => {
  it('saves a logged-in player’s round by itself, in a polite live region', async () => {
    const { save, note } = renderNote({ auth: loggedIn });

    expect(note()).toHaveAttribute('aria-live', 'polite');
    expect(note()).not.toHaveAttribute('role');
    expect(await screen.findByText('Saving…')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'your scores' })).toHaveAttribute(
      'href',
      '/scores',
    );
    expect(note()).toHaveTextContent('Saved to your scores.');
    expect(save).toHaveBeenCalledExactlyOnceWith('round-1', result);
  });

  it('says the place on the board only when this round got it (ADR 0063)', async () => {
    const savedWith = (thisRound: boolean): RoundsApi['save'] => {
      const place = { region: null, rank: 1, players: 9, thisRound };
      return async (id, played) => ({ ...(await fakeRoundsApi().save(id, played)), place });
    };
    const first = renderNote({ auth: loggedIn, rounds: { save: savedWith(true) } });
    await screen.findByRole('link', { name: 'your scores' });
    expect(first.note()).toHaveTextContent(
      'Saved to your scores. That puts you 1st on the world leaderboard.',
    );
    cleanup();

    // An earlier round of theirs is on the board.
    const slower = renderNote({ auth: loggedIn, rounds: { save: savedWith(false) } });
    await screen.findByRole('link', { name: 'your scores' });
    expect(slower.note()).toHaveTextContent(/^Saved to your scores\.$/);
  });

  it('says a saved round with territories is on no leaderboard (ADR 0046)', async () => {
    const played = { ...result, config: { ...result.config, territories: true } };
    render(
      <AuthProvider api={{ ...fakeAuthApi(), ...loggedIn }}>
        <RoundsApiContext value={fakeRoundsApi()}>
          <MemoryRouter>
            <RoundSaveNote roundId="round-1" result={played} />
          </MemoryRouter>
        </RoundsApiContext>
      </AuthProvider>,
    );
    await screen.findByRole('link', { name: 'your scores' });
    expect(document.querySelector('.results-save')).toHaveTextContent(
      'Saved to your scores. With territories, it’s on no leaderboard.',
    );
  });

  it('saves only once in StrictMode, which runs its effects twice', async () => {
    const { save } = renderNote({ auth: loggedIn, strict: true });
    await screen.findByRole('link', { name: 'your scores' });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('waits for the session, then saves', async () => {
    const { call: getSession, answer } = heldCall<SessionUser>();
    const { save, note } = renderNote({ auth: { getSession } });

    expect(note()).toBeEmptyDOMElement();
    expect(save).not.toHaveBeenCalled();

    await answer(ann);
    expect(await screen.findByRole('link', { name: 'your scores' })).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('holds the save back until it is ready, e.g. the bests are read', async () => {
    const save = vi.fn(fakeRoundsApi().save);
    const note = (ready: boolean) => (
      <AuthProvider api={{ ...fakeAuthApi(), ...loggedIn }}>
        <RoundsApiContext value={{ ...fakeRoundsApi(), save }}>
          <MemoryRouter>
            <RoundSaveNote roundId="round-1" result={result} ready={ready} />
          </MemoryRouter>
        </RoundsApiContext>
      </AuthProvider>
    );
    const { rerender } = render(note(false));
    await act(async () => {});
    expect(save).not.toHaveBeenCalled();

    rerender(note(true));
    expect(await screen.findByRole('link', { name: 'your scores' })).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('offers a logged-out player to log in or register, without saving', async () => {
    const { save, note } = renderNote();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'register' })).toHaveAttribute('href', '/register');
    expect(note()).toHaveTextContent(
      'Log in or register to save this round and put the countries you got right on your globe.',
    );
    expect(save).not.toHaveBeenCalled();
    // Kept, so it can be saved once they're back. An effect keeps it after the link
    // renders, and findBy can resolve before effects run: flush them first.
    await act(async () => {});
    expect(keptId()).toBe('round-1');
  });

  it('forgets a kept round once it is saved', async () => {
    keepPendingRound('round-1', result);
    renderNote({ auth: loggedIn });
    await screen.findByRole('link', { name: 'your scores' });
    expect(keptId()).toBeUndefined();
  });

  it('keeps nothing for a logged-in player', async () => {
    renderNote({ auth: loggedIn, rounds: { save: () => Promise.reject(apiError(500)) } });
    await screen.findByRole('button', { name: 'Try again' });
    expect(keptId()).toBeUndefined();
  });

  it('shows nothing when the API can’t be reached at startup', async () => {
    const getSession = vi.fn(() => Promise.reject(apiError(0, false)));
    const { save, note } = renderNote({ auth: { getSession } });
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    // Let the rejection settle into the `unavailable` state.
    await act(async () => {});
    expect(note()).toBeEmptyDOMElement();
    expect(save).not.toHaveBeenCalled();
    expect(keptId()).toBeUndefined();
  });

  it('can try again, with the same round id, when the server can’t be reached', async () => {
    const user = userEvent.setup();
    const fake = fakeRoundsApi();
    let fail = true;
    const { save, note } = renderNote({
      auth: loggedIn,
      rounds: {
        save: (id, round) => (fail ? Promise.reject(apiError(500, false)) : fake.save(id, round)),
      },
    });

    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(note()).toHaveTextContent("Couldn't save: can't reach the server. Try again");

    fail = false;
    await user.click(retry);
    // The button is gone: focus stays on the note, not the page.
    expect(note()).toHaveFocus();
    expect(await screen.findByRole('link', { name: 'your scores' })).toBeInTheDocument();
    expect(save.mock.calls).toEqual([
      ['round-1', result],
      ['round-1', result],
    ]);
  });

  it.each([
    [400, "Couldn't save: the server didn't accept this round.", false],
    [500, "Couldn't save: something went wrong on the server.", true],
  ])('words a %i from the API on its own', async (status, message, canRetry) => {
    // Kept from before logging in.
    keepPendingRound('round-1', result);
    const { note } = renderNote({
      auth: loggedIn,
      rounds: { save: () => Promise.reject(apiError(status)) },
    });
    await vi.waitFor(() => expect(note()).toHaveTextContent(message));
    expect(screen.queryByRole('button', { name: 'Try again' }) !== null).toBe(canRetry);
    // A round the server rejected can never be saved; one that failed otherwise can.
    expect(keptId()).toBe(canRetry ? 'round-1' : undefined);
  });

  it('says how long to wait after saving too many rounds (429), and keeps the round', async () => {
    keepPendingRound('round-1', result);
    const limited = new ApiError('Too many requests. Wait 3 minutes, then try again.', {
      status: 429,
      reachedApi: true,
    });
    const { note } = renderNote({
      auth: loggedIn,
      rounds: { save: () => Promise.reject(limited) },
    });

    await vi.waitFor(() =>
      expect(note()).toHaveTextContent(
        "Couldn't save right now. Too many requests. Wait 3 minutes, then try again. Try again",
      ),
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(keptId()).toBe('round-1');
  });

  it('shows the player as logged out when the session ended on the server (401)', async () => {
    const { note } = renderNote({
      auth: loggedIn,
      rounds: { save: () => Promise.reject(apiError(401)) },
    });
    await vi.waitFor(() =>
      expect(note()).toHaveTextContent(
        "Couldn't save: you're no longer logged in. Log in again to save this round.",
      ),
    );
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'auth state' })).toHaveTextContent('anonymous');
    // Kept for after logging in again, as the same player only.
    expect(keptId()).toBe('round-1');
    expect(keptId('Bob')).toBeUndefined();
  });

  it('leaves a round begun meanwhile when the session turns out to have ended', async () => {
    const save = heldCall<Awaited<ReturnType<RoundsApi['save']>>>();
    renderNote({ auth: loggedIn, rounds: { save: save.call } });
    await screen.findByText('Saving…');
    keepPlayingRound('round-2', startRound(result.config, [{ targetId: 'BBB' }], 5000), 'Ann');
    await save.fail(apiError(401));
    expect(waitingRound('Ann')?.roundId).toBe('round-2');
  });

  it('keeps following a save that started, if the player logs out meanwhile', async () => {
    const user = userEvent.setup();
    let finishSave: () => void = () => {};
    const fake = fakeRoundsApi();
    const { note } = renderNote({
      auth: loggedIn,
      rounds: {
        save: (id, round) =>
          new Promise((resolve) => (finishSave = () => resolve(fake.save(id, round)))),
      },
    });
    await screen.findByText('Saving…');

    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(screen.getByRole('status', { name: 'auth state' })).toHaveTextContent('anonymous');
    expect(note()).toHaveTextContent('Saving…');

    finishSave();
    expect(await screen.findByRole('link', { name: 'your scores' })).toBeInTheDocument();
  });

  describe('the place a logged-out player would have (ADR 0040)', () => {
    async function offer(
      wouldRank: LeaderboardsApi['wouldRank'],
      {
        regions = [],
        total = 10,
        territories = false,
        roundId = crypto.randomUUID(),
      }: { regions?: string[]; total?: number; territories?: boolean; roundId?: string } = {},
    ) {
      const asked = vi.fn(wouldRank);
      const played = {
        ...result,
        config: { ...result.config, regions, territories },
        score: 9,
        total,
      };
      render(
        <AuthProvider api={fakeAuthApi()}>
          <LeaderboardsApiContext value={{ ...fakeLeaderboardsApi(), wouldRank: asked }}>
            <MemoryRouter>
              <RoundSaveNote roundId={roundId} result={played} />
            </MemoryRouter>
          </LeaderboardsApiContext>
        </AuthProvider>,
      );
      await screen.findByRole('link', { name: 'register' });
      await act(async () => {});
      return { asked, note: document.querySelector('.results-save') };
    }

    it('says it before the offer to log in, for the round’s own board', async () => {
      const { asked, note } = await offer(() => Promise.resolve(4), { regions: ['Europe'] });
      expect(note).toHaveTextContent(
        'That would put you 4th on the Europe leaderboard. Log in or register to save this round and put the countries you got right on your globe.',
      );
      expect(asked).toHaveBeenCalledExactlyOnceWith('map-click', 'click', 'Europe', {
        score: 9,
        durationMs: 1000,
      });
    });

    it('is asked once, also when the results are shown again (ADR 0070)', async () => {
      const roundId = 'shown-again';
      expect((await offer(() => Promise.resolve(4), { roundId })).asked).toHaveBeenCalledOnce();
      cleanup();
      const again = await offer(() => Promise.resolve(5), { roundId });
      expect(again.asked).not.toHaveBeenCalled();
      expect(again.note).toHaveTextContent('That would put you 4th');
    });

    it('is left out for a round too fast to rank, or if the server can’t say', async () => {
      const plain = /^Log in or register to save this round/;
      expect((await offer(() => Promise.resolve(null))).note).toHaveTextContent(plain);
      document.body.innerHTML = '';
      const failed = await offer(() => Promise.reject(apiError(429)));
      expect(failed.note).toHaveTextContent(plain);
    });

    it('is not asked for a round on no board', async () => {
      const rank = () => Promise.resolve(1);
      expect((await offer(rank, { regions: ['Asia', 'Europe'] })).asked).not.toHaveBeenCalled();
      document.body.innerHTML = '';
      expect((await offer(rank, { total: 5 })).asked).not.toHaveBeenCalled();
      document.body.innerHTML = '';
      // ADR 0046: rounds with territories are on no board.
      expect((await offer(rank, { territories: true })).asked).not.toHaveBeenCalled();
    });
  });
});
