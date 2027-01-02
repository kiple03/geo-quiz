import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noteLoggedIn } from '../../auth/loggedOut';
import { ApiError } from '../../data/api';
import type { Voyage, VoyageApi, VoyageRound } from '../../data/voyage';
import { createTrialVoyageApi } from '../../data/voyageTrial/trialVoyage';
// Loaded by the made-up week: here beforehand, as the clock is a fake one.
import '../../data/voyageTrial/trialArrival';
import { fixtureCountries, fixtureLoaders } from '../../test/fixtures';
import { fakeClock } from '../../test/clock';
import { logOutFromHeader } from '../../test/accountMenu';
import { heldCall } from '../../test/heldCall';
import { renderApp } from '../../test/renderApp';
import {
  clearKeptVoyage,
  dropKeptVoyageOwnedBy,
  finishedVoyage,
  keepFinishedVoyage,
  playingVoyage,
} from './keptVoyage';
import { loadVoyage } from './loadVoyage';

const [first, second] = fixtureCountries;
const HOUR = 3_600_000;
/** The new stamp is looked at for 2.5 s. */
const WAIT = { timeout: 8000 };

const day = (): VoyageRound => ({
  date: '2027-01-07',
  until: Date.now() + HOUR,
  questions: [
    {
      modeId: 'capital-country',
      method: 'pick',
      targetId: first.id,
      options: [first.id, second.id],
    },
    { modeId: 'flag-name', method: 'type', targetId: second.id },
  ],
});

/** A server with the made-up week's last day; `finish` arrives there. */
async function server({ guest = false } = {}) {
  const trial = createTrialVoyageApi();
  const before = (await trial.voyage())!;
  const arrival = await trial.arrive(null);
  const board = arrival.board.map((entry) => (guest && entry.you ? { ...entry, guest } : entry));
  const after: Voyage = { ...before, arrival: { ...arrival, board } };
  return {
    arrive: undefined,
    voyage: vi.fn<VoyageApi['voyage']>(() => Promise.resolve(before)),
    round: vi.fn<VoyageApi['round']>(() => Promise.resolve(day())),
    finish: vi.fn<VoyageApi['finish']>(() => Promise.resolve(after)),
    after,
  };
}
const ann = { getSession: () => Promise.resolve({ username: 'Ann' }) };

async function answerFirst() {
  await user.click(await screen.findByRole('button', { name: new RegExp(first.name) }));
  await user.click(await screen.findByRole('button', { name: 'Next question' }));
}
async function answerSecond() {
  await user.type(await screen.findByRole('textbox'), `${second.name}{Enter}`);
  await user.click(await screen.findByRole('button', { name: 'Finish' }));
}

fakeClock();
let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

describe('the Daily voyage’s round (ADR 0068)', () => {
  it('goes through the games, sends the answers and shows the way there once', async () => {
    const voyage = await server();
    const { unmount } = renderApp('/voyage', { voyage, auth: ann });
    await user.click(await screen.findByRole('link', { name: 'Start today’s voyage' }));
    await answerFirst();
    await answerSecond();

    // The way there ends in the journal, for today's stamp.
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(voyage.finish).toHaveBeenCalledOnce();
    const [sent] = voyage.finish.mock.lastCall!;
    expect(sent.date).toBe('2027-01-07');
    expect(sent.answers.map(({ answer }) => answer)).toEqual([first.id, second.id]);
    // Saved: nothing is left to send.
    expect(localStorage.getItem('geo-quiz.voyageRound')).toBeNull();
    unmount();

    voyage.voyage.mockResolvedValue(voyage.after);
    renderApp('/voyage', { voyage, auth: ann });
    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(voyage.finish).toHaveBeenCalledOnce();
  });

  it('goes on where it was left, with the same questions and its clock running', async () => {
    const voyage = await server();
    const left = renderApp('/play/voyage', { voyage });
    await answerFirst();
    expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
    const { askedAt } = playingVoyage(undefined)!.state;
    left.unmount();

    renderApp('/voyage', { voyage });
    await user.click(await screen.findByRole('link', { name: 'Go on with the round' }));
    expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
    expect(voyage.round).toHaveBeenCalledOnce();
    expect(playingVoyage(undefined)!.state.askedAt).toBe(askedAt);
  });

  it('has a clean map for every question, without the answers before it', async () => {
    const voyage = await server();
    const [pick, type] = day().questions;
    const questions = [pick, { ...type, modeId: 'map-click' }, { ...pick, targetId: second.id }];
    voyage.round.mockResolvedValue({ ...day(), questions });
    const { container } = renderApp('/play/voyage', { voyage });
    const kinds = ['asked', 'correct', 'wrong', 'reveal', 'past-correct', 'past-wrong'];
    const marks = kinds.map((kind) => `.world-map__shape--${kind}`).join();
    const marked = () =>
      [...container.querySelectorAll(`${marks}, .inset-map-answer`)].map((shape) =>
        shape.getAttribute('data-id'),
      );
    await answerFirst();
    // "Which country is marked?": only that one is.
    const field = await screen.findByRole('textbox');
    await waitFor(() => expect(new Set(marked())).toEqual(new Set([second.id])));
    await user.type(field, `${second.name}{Enter}`);
    expect(new Set(marked())).toEqual(new Set([second.id]));
    await user.click(await screen.findByRole('button', { name: 'Next question' }));
    expect(await screen.findByText(/Question 3 of 3/)).toBeInTheDocument();
    expect(marked()).toEqual([]);
  });

  it('is only for the player who left it, and only until its day is over', async () => {
    const voyage = await server();
    renderApp('/play/voyage', { voyage, auth: ann });
    await answerFirst();
    expect(playingVoyage('ann')).toBeDefined();
    expect(playingVoyage('Bo')).toBeUndefined();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * HOUR);
    expect(playingVoyage('Ann')).toBeUndefined();
    vi.restoreAllMocks();
    dropKeptVoyageOwnedBy('ANN');
    expect(playingVoyage('Ann')).toBeUndefined();
  });

  describe('after Log out (ADR 0079)', () => {
    /** Ann answers one question and logs out; a guest answers one of a round of their own. */
    async function annThenGuest() {
      const voyage = await server();
      const page = renderApp('/play/voyage', { voyage, auth: ann });
      await answerFirst();
      const left = playingVoyage('Ann')!.state;
      await logOutFromHeader(user);
      await user.click(await screen.findByRole('link', { name: 'Start today’s voyage' }));
      expect(await screen.findByText(/Question 1 of 2/)).toBeInTheDocument();
      page.unmount();
      return { voyage, left };
    }

    it('keeps the round for its player, its clock running, beside a guest’s', async () => {
      const { voyage, left } = await annThenGuest();
      expect(playingVoyage(undefined)?.owner).toBeUndefined();
      await act(() => vi.advanceTimersByTimeAsync(60_000));

      noteLoggedIn('Ann');
      renderApp('/voyage', { voyage, auth: ann });
      await user.click(await screen.findByRole('link', { name: 'Go on with the round' }));
      expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
      // From the round's start: not a moment is left out.
      expect(playingVoyage('Ann')!.state).toMatchObject({
        startedAt: left.startedAt,
        askedAt: left.askedAt,
      });
      await answerSecond();
      await waitFor(() => expect(voyage.finish).toHaveBeenCalledOnce());
      const [sent] = voyage.finish.mock.lastCall!;
      expect(sent.startedAt).toBe(left.startedAt);
      expect(sent.finishedAt - sent.startedAt).toBeGreaterThanOrEqual(60_000);
      const [, last] = sent.answers;
      expect(last.answeredAt - last.askedAt).toBeGreaterThanOrEqual(60_000);
      // The guest's is still theirs.
      expect(playingVoyage(undefined)?.owner).toBeUndefined();
      expect(playingVoyage(undefined)).toBeDefined();
    });

    it('gives a player known late their own round, not the guest’s on screen', async () => {
      const { voyage, left } = await annThenGuest();
      noteLoggedIn('Ann');
      const session = heldCall<{ username: string }>();
      renderApp('/play/voyage', { voyage, auth: { getSession: session.call } });
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(await screen.findByText(/Question 1 of 2/)).toBeInTheDocument();
      await session.answer({ username: 'Ann' });
      expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
      expect(playingVoyage('Ann')!.state.answers).toEqual(left.answers);
      expect(playingVoyage('Bo')?.owner).toBeUndefined();
      expect(playingVoyage('Bo')).toBeDefined();
    });

    it('never gives a player known late the round of someone whose login ended', async () => {
      const voyage = await server();
      const page = renderApp('/play/voyage', { voyage, auth: ann });
      await answerFirst();
      page.unmount();
      const session = heldCall<{ username: string }>();
      renderApp('/play/voyage', { voyage, auth: { getSession: session.call } });
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
      await session.answer({ username: 'Bo' });
      expect(await screen.findByText(/Question 1 of 2/)).toBeInTheDocument();
      expect(playingVoyage('Ann')!.state.answers).toHaveLength(1);
    });

    it('gives no guest’s round to a player who has arrived', async () => {
      const { voyage } = await annThenGuest();
      dropKeptVoyageOwnedBy('Ann');
      noteLoggedIn('Ann');
      voyage.voyage.mockResolvedValue(voyage.after);
      renderApp('/play/voyage', { voyage, auth: ann });
      expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    });

    it('leaves a guest’s round alone when the player known late has arrived', async () => {
      const { voyage } = await annThenGuest();
      dropKeptVoyageOwnedBy('Ann');
      noteLoggedIn('Ann');
      const session = heldCall<{ username: string }>();
      renderApp('/play/voyage', { voyage, auth: { getSession: session.call } });
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(await screen.findByText(/Question 1 of 2/)).toBeInTheDocument();
      voyage.voyage.mockResolvedValue(voyage.after);
      await session.answer({ username: 'Ann' });
      expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
      expect(playingVoyage('Ann')?.owner).toBeUndefined();
      expect(playingVoyage('Bo')).toBeDefined();
    });

    it('keeps a round for each player also when storage takes none', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Full', 'QuotaExceededError');
      });
      try {
        const { left } = await annThenGuest();
        noteLoggedIn('Ann');
        expect(playingVoyage('Ann')).toMatchObject({ owner: 'Ann', state: left });
        expect(playingVoyage('Bo')?.state.answers).toEqual([]);
      } finally {
        vi.restoreAllMocks();
        clearKeptVoyage('Ann');
        clearKeptVoyage(undefined);
      }
    });

    it('drops the round when its day is over: nothing is sent, and there is no stamp', async () => {
      const { voyage } = await annThenGuest();
      vi.setSystemTime(Date.now() + 2 * HOUR);
      noteLoggedIn('Ann');
      expect(playingVoyage('Ann')).toBeUndefined();
      renderApp('/voyage', { voyage, auth: ann });
      expect(await screen.findByRole('link', { name: 'Start today’s voyage' })).toBeInTheDocument();
      expect(voyage.finish).not.toHaveBeenCalled();
      expect(screen.queryByAltText(/^Stamp: The Bahamas/)).not.toBeInTheDocument();
    });

    it('goes on for a player whose login ended by itself', async () => {
      const voyage = await server();
      const page = renderApp('/play/voyage', { voyage, auth: ann });
      await answerFirst();
      page.unmount();
      renderApp('/play/voyage', { voyage });
      expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
      expect(playingVoyage(undefined)?.owner).toBe('Ann');
    });
  });

  it('moves a guest’s round to the player who logs in during it', async () => {
    const voyage = await server();
    const guest = renderApp('/play/voyage', { voyage });
    await answerFirst();
    guest.unmount();
    renderApp('/play/voyage', { voyage, auth: ann });
    await screen.findByText(/Question 2 of 2/);
    expect(playingVoyage('Ann')?.owner).toBe('Ann');
    expect(playingVoyage('Bo')).toBeUndefined();
  });

  it('reads a round kept by the version before', async () => {
    const voyage = await server();
    renderApp('/play/voyage', { voyage, auth: ann });
    await answerFirst();
    cleanup();
    const { slots } = JSON.parse(localStorage.getItem('geo-quiz.voyageRound')!) as {
      slots: object[];
    };
    localStorage.setItem('geo-quiz.voyageRound', JSON.stringify({ version: 1, ...slots[0] }));
    renderApp('/play/voyage', { voyage, auth: ann });
    expect(await screen.findByText(/Question 2 of 2/)).toBeInTheDocument();
  });

  it('gives no second round to a player who finished', async () => {
    const voyage = await server();
    voyage.voyage.mockResolvedValue(voyage.after);
    renderApp('/play/voyage', { voyage, auth: ann });
    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
  });

  it('sends a round that the browser’s storage didn’t take', async () => {
    const voyage = await server();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    try {
      renderApp('/play/voyage', { voyage, auth: ann });
      await answerFirst();
      await answerSecond();
      await waitFor(() => expect(voyage.finish).toHaveBeenCalledOnce());
      expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
      expect(finishedVoyage('Ann')).toBeUndefined();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('goes on after a reload although storage took no more of the round', async () => {
    const voyage = await server();
    renderApp('/play/voyage', { voyage });
    await screen.findByRole('button', { name: new RegExp(first.name) });
    const kept = localStorage.getItem('geo-quiz.voyageRound')!;
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, text) {
      if (text.length > kept.length) throw new DOMException('Full', 'QuotaExceededError');
      setItem.call(this, key, text);
    });
    try {
      await answerFirst();
      await screen.findByText(/Question 2 of 2/);
      // What a reload finds: the round as it was, not nothing.
      expect(JSON.parse(localStorage.getItem('geo-quiz.voyageRound')!)).toEqual(JSON.parse(kept));
      // This page goes on with the newest.
      expect(playingVoyage(undefined)!.state.answers).toHaveLength(1);
    } finally {
      vi.restoreAllMocks();
      clearKeptVoyage(undefined);
    }
  });

  it('starts the clock only once the map is there', async () => {
    const voyage = await server();
    let mapComes = () => {};
    const world = new Promise<void>((resolve) => (mapComes = resolve));
    const loaders = { ...fixtureLoaders, world: () => world.then(fixtureLoaders.world) };
    renderApp('/play/voyage', { voyage, loaders });
    expect(await screen.findByText('Loading the round…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(50));
    const there = Date.now();
    mapComes();
    await screen.findByRole('button', { name: new RegExp(first.name) });
    expect(playingVoyage(undefined)!.state.askedAt).toBeGreaterThanOrEqual(there);
  });

  it('doesn’t bring a guest’s round back after a login saved it', async () => {
    const guests = await server({ guest: true });
    const voyage = { ...guests, dayOffSeen: vi.fn(), stormsSeen: vi.fn() };
    const finished = { date: '2027-01-07', startedAt: 1, finishedAt: 2, answers: [] };
    keepFinishedVoyage({ round: finished });
    let guestAnswer = () => {};
    voyage.finish.mockReturnValueOnce(
      new Promise((resolve) => (guestAnswer = () => resolve(voyage.after))),
    );
    const guest = loadVoyage(voyage, undefined);
    const saving = await server();
    voyage.finish.mockResolvedValueOnce(saving.after);
    await loadVoyage(voyage, 'Ann');
    expect(finishedVoyage('Bo')).toBeUndefined();
    guestAnswer();
    await guest;
    expect(finishedVoyage('Bo')).toBeUndefined();
  });

  it('shows the way there once, also when the login is known late', async () => {
    const voyage = await server({ guest: true });
    const getSession = vi.fn(() => Promise.reject<null>(new Error('Down')));
    renderApp('/play/voyage', { voyage, auth: { getSession } });
    await answerFirst();
    await answerSecond();
    await user.click(await screen.findByRole('button', { name: 'Press the stamp' }, WAIT));
    await screen.findByAltText('Stamp: The Bahamas', undefined, WAIT);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);

    getSession.mockResolvedValue(null);
    fireEvent.focus(window);
    expect(
      await screen.findByText('Log in today to keep your stamp and streak'),
    ).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    expect(voyage.finish).toHaveBeenCalledOnce();
  });

  it('keeps a round that couldn’t be sent, and sends it on the next visit', async () => {
    const voyage = await server();
    voyage.finish.mockRejectedValueOnce(new ApiError('Down', { status: 503, reachedApi: true }));
    renderApp('/play/voyage', { voyage, auth: ann });
    await answerFirst();
    await answerSecond();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(voyage.finish).toHaveBeenCalledTimes(2);
    expect(finishedVoyage('Ann')).toBeUndefined();
  });

  it('drops a round the server refuses', async () => {
    const voyage = await server();
    voyage.finish.mockRejectedValue(new ApiError('Too late', { status: 400, reachedApi: true }));
    renderApp('/play/voyage', { voyage, auth: ann });
    await answerFirst();
    await answerSecond();
    expect(await screen.findByRole('link', { name: 'Start today’s voyage' })).toBeInTheDocument();
    expect(finishedVoyage('Ann')).toBeUndefined();
  });

  it('shows a logged-out player’s arrival again, and saves it once they log in', async () => {
    const voyage = await server({ guest: true });
    const playing = renderApp('/play/voyage', { voyage });
    await answerFirst();
    await answerSecond();
    await screen.findByRole('dialog');
    playing.unmount();

    const later = renderApp('/voyage', { voyage });
    expect(await screen.findByAltText('Stamp: The Bahamas')).toBeInTheDocument();
    // Counted once: the server is told that it has answered this one.
    expect(voyage.finish.mock.calls.map(([, again]) => again)).toEqual([false, true]);
    later.unmount();

    const saving = await server();
    renderApp('/', { voyage: saving, auth: ann });
    await waitFor(() => expect(saving.finish).toHaveBeenCalledOnce());
    await waitFor(() => expect(finishedVoyage('Ann')).toBeUndefined());
  });

  it('leads on to today’s round after one finished past midnight, still saved by a login', async () => {
    const voyage = await server({ guest: true });
    // The day it is about ended twenty minutes ago.
    voyage.after.arrival!.nextAt = Date.now() - HOUR / 3;
    const playing = renderApp('/play/voyage', { voyage });
    await answerFirst();
    await answerSecond();
    await screen.findByRole('dialog');
    playing.unmount();

    renderApp('/voyage', { voyage });
    expect(await screen.findByRole('link', { name: 'Start today’s voyage' })).toBeInTheDocument();
    expect(voyage.finish).toHaveBeenCalledOnce();
    expect(finishedVoyage('Ann')).toBeDefined();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + HOUR);
    expect(finishedVoyage('Ann')).toBeUndefined();
    vi.restoreAllMocks();
  });

  it('keeps the round of a player whose login had ended', async () => {
    const voyage = await server({ guest: true });
    renderApp('/play/voyage', { voyage, auth: ann });
    await answerFirst();
    await answerSecond();
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(finishedVoyage('Ann')).toBeDefined();
  });

  it('is left out of a site without a voyage', async () => {
    const voyage = { ...(await server()), voyage: () => Promise.resolve(null) };
    const home = renderApp('/', { voyage });
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Daily voyage/ })).toBeNull());
    home.unmount();
    renderApp('/play/voyage', { voyage });
    expect(await screen.findByText('There is no voyage today.')).toBeInTheDocument();
  });
});
