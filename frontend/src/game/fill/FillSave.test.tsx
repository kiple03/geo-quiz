import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BACK_FROM_AUTH } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import type { AuthApi } from '../../data/auth';
import type { FillBest, FillResultsApi } from '../../data/fillResults';
import { fakeClock } from '../../test/clock';
import { heldCall } from '../../test/heldCall';
import { renderApp } from '../../test/renderApp';
import { finish, newFillGame, startClock, addFound } from './fillGame';
import { keepFinishedFill } from './keptGame';

fakeClock(['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']);

const ann: Partial<AuthApi> = { getSession: () => Promise.resolve({ username: 'Ann' }) };

/** Ann's best of the whole world: 1 country in 9 s. */
const best: FillBest = {
  region: null,
  hard: false,
  played: 3,
  full: 0,
  best: {
    id: 'old',
    region: null,
    hard: false,
    found: 1,
    total: 2,
    durationMs: 9000,
    startedAt: 0,
    finishedAt: 9000,
    savedAt: 9000,
  },
};

async function play(path: string, fill: Partial<FillResultsApi>, auth = ann) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderApp(path, { fill, auth });
  const field = await screen.findByRole('textbox', { name: 'Type a country' });
  return { user, field };
}

async function giveUp(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Give up' }));
  await user.click(screen.getByRole('button', { name: 'Yes' }));
}

type HeldSave = ReturnType<typeof heldCall<Awaited<ReturnType<FillResultsApi['save']>>>>;

describe('Saving Fill the map', () => {
  it('saves a logged-in player’s game with what was found, and tells the place', async () => {
    const save = vi.fn<FillResultsApi['save']>((id, game) =>
      Promise.resolve({
        result: { ...best.best, id, found: game.found.length },
        place: { rank: 12, players: 40 },
      }),
    );
    const { user, field } = await play('/play/fill-the-map', {
      save,
      bests: () => Promise.resolve([best]),
    });
    await user.type(field, 'betaland');
    await act(() => vi.advanceTimersByTime(4000));
    await giveUp(user);
    expect(await screen.findByText('12th on the world leaderboard.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
    const [, sent] = save.mock.calls[0];
    expect(sent).toMatchObject({ region: null, hard: false, total: 2 });
    expect(sent.found.map((f) => f.id)).toEqual(['BBB']);
    // 1 in 4 s beats 1 in 9 s.
    expect(screen.getByText('New best')).toBeInTheDocument();
  });

  it('shows the best for these settings when it isn’t beaten', async () => {
    const { user } = await play('/play/fill-the-map', { bests: () => Promise.resolve([best]) });
    await screen.findByRole('button', { name: 'Give up' });
    await act(async () => {});
    await giveUp(user);
    expect(screen.getByText(/Your best:/)).toHaveTextContent('Your best: 1 in 0:09');
    // A game with nothing found isn't saved.
    expect(screen.queryByText('Saving…')).not.toBeInTheDocument();
  });

  it('tells a logged-out player the place it would have, and saves it after logging in', async () => {
    const anonymous: Partial<AuthApi> = { getSession: () => Promise.resolve(null) };
    const wouldRank = vi.fn<FillResultsApi['wouldRank']>(() => Promise.resolve(7));
    const { user, field } = await play('/play/fill-the-map?map=hard', { wouldRank }, anonymous);
    await user.type(field, 'alphaland');
    await giveUp(user);
    expect(
      await screen.findByText(/This would be 7th on the hard world leaderboard\./),
    ).toHaveTextContent('Log in or register to save this map.');
    expect(wouldRank).toHaveBeenCalledWith(
      { region: null, hard: true },
      { found: 1, durationMs: expect.any(Number) as number },
    );
  });

  describe('when the answer comes after another map was begun', () => {
    const kept = () => JSON.parse(sessionStorage.getItem('geo-quiz.fillGame') ?? 'null') as unknown;

    /** Ends a map, begins the next one, and only then answers the save. */
    async function answerLate(respond: (held: HeldSave) => Promise<void>) {
      const held: HeldSave = heldCall();
      const { user, field } = await play('/play/fill-the-map', { save: held.call });
      await user.type(field, 'betaland');
      await giveUp(user);
      await screen.findByText('Saving…');
      await user.click(screen.getByRole('button', { name: 'Play again' }));
      await user.type(await screen.findByRole('textbox', { name: 'Type a country' }), 'alphaland');
      await respond(held);
    }

    it('keeps the new map once the one before is saved', async () => {
      await answerLate(({ answer }) => answer({ result: best.best, place: null }));
      expect(kept()).toMatchObject({ kind: 'playing', game: { found: [{ id: 'AAA' }] } });
    });

    it.each([400, 401])('keeps the new map when saving fails with %i', async (status) => {
      await answerLate(({ fail }) => fail(new ApiError('No.', { status, reachedApi: true })));
      expect(kept()).toMatchObject({ kind: 'playing', game: { found: [{ id: 'AAA' }] } });
    });
  });

  it('shows and saves a game kept for saving when back from logging in', async () => {
    let game = startClock(newFillGame({ region: 'Europe', hard: true }, 1), 1000, 1000);
    game = addFound(game, 'AAA', 6000);
    game = finish(game, 'full', 6000);
    keepFinishedFill(game, 'kept-id');
    const save = vi.fn<FillResultsApi['save']>((id, sent) =>
      Promise.resolve({
        result: { ...best.best, id, found: sent.found.length },
        place: { rank: 3, players: 9 },
      }),
    );
    renderApp(
      { pathname: '/play/fill-the-map', search: '?region=europe&map=hard', state: BACK_FROM_AUTH },
      { fill: { save }, auth: ann },
    );
    expect(await screen.findByText('3rd on the hard Europe leaderboard.')).toBeInTheDocument();
    expect(save.mock.calls[0][0]).toBe('kept-id');
    expect(
      screen.getByRole('heading', { name: /^The whole map: 1 of 1 in 0:05/ }),
    ).toBeInTheDocument();
  });
});
