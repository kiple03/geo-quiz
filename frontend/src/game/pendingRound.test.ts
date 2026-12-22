import type { AnswerMethod, RoundConfig, RoundResult } from './engine/types';
import { answerQuestion, startRound, type RoundState } from './engine/round';
import {
  clearPendingRound,
  clearPlayingRound,
  dropPendingRoundOwnedBy,
  keepPendingRound,
  keepPlayingRound,
  markRoundLeft,
  pendingRoundFor,
  playingRoundFor,
  waitingRound,
} from './pendingRound';

const KEY = 'geo-quiz.pendingRound';

const config = (
  modeId: string,
  regions: string[] = [],
  answerMethod: AnswerMethod = 'pick',
  territories = false,
): RoundConfig => ({
  modeId,
  answerMethod,
  questionCount: 10,
  autoAdvanceMs: 1000,
  regions,
  territories,
});

const result: RoundResult = {
  config: config('map-click', ['Europe']),
  answers: [
    {
      question: { targetId: 'AAA' },
      answer: 'AAA',
      correct: true,
      askedAt: 1000,
      answeredAt: 2000,
    },
    {
      question: { targetId: 'BBB', options: ['BBB', 'AAA'] },
      answer: 'AAA',
      correct: false,
      askedAt: 2200,
      answeredAt: 2500,
    },
  ],
  score: 1,
  total: 2,
  startedAt: 1000,
  finishedAt: 3000,
  durationMs: 1300,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pendingRound', () => {
  it('gives back a kept round for the same mode and regions', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(config('map-click', ['Europe']), 'ann')).toEqual({
      roundId: 'round-1',
      result,
    });
  });

  it('gives nothing for another mode, answer method, regions or territories setting', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(config('capital', ['Europe']), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe'], 'type'), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click'), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe', 'Africa']), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe'], 'pick', true), 'ann')).toBeUndefined();
    // Still kept for its own settings.
    expect(pendingRoundFor(config('map-click', ['Europe']), 'ann')?.roundId).toBe('round-1');
  });

  it('keeps one round: a newer one replaces it', () => {
    keepPendingRound('round-1', result);
    keepPendingRound('round-2', result);
    expect(pendingRoundFor(result.config, 'ann')?.roundId).toBe('round-2');
  });

  it('clears only the given round, or any round without an id', () => {
    keepPendingRound('round-2', result);
    clearPendingRound('round-1');
    expect(pendingRoundFor(result.config, 'ann')?.roundId).toBe('round-2');
    clearPendingRound('round-2');
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();

    keepPendingRound('round-3', result);
    clearPendingRound();
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
  });

  it('gives a round kept for a known player only to them, in any case', () => {
    keepPendingRound('round-1', result, 'Ann');
    expect(pendingRoundFor(result.config, 'bob')).toBeUndefined();
    expect(pendingRoundFor(result.config, 'ann')?.owner).toBe('Ann');
    expect(pendingRoundFor(result.config, 'ANN')?.roundId).toBe('round-1');
  });

  it('gives a round with no known player to whoever logs in', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(result.config, 'bob')).toEqual({ roundId: 'round-1', result });
  });

  it.each([
    ['not JSON', '{oops'],
    // Version 3 had no kinds of round (ADR 0029).
    [
      'another version',
      JSON.stringify({ version: 3, kind: 'finished', roundId: 'round-1', result }),
    ],
    ['no kind', JSON.stringify({ version: 4, roundId: 'round-1', result })],
    ['no round id', JSON.stringify({ version: 4, kind: 'finished', result })],
    [
      'an owner that isn’t a name',
      JSON.stringify({ version: 4, kind: 'finished', roundId: 'round-1', result, owner: 7 }),
    ],
    [
      'an answer without a time',
      JSON.stringify({
        version: 4,
        kind: 'finished',
        roundId: 'round-1',
        result: { ...result, answers: [{ ...result.answers[0], answeredAt: 'soon' }] },
      }),
    ],
    [
      'a config without an answer method',
      JSON.stringify({
        version: 4,
        kind: 'finished',
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, answerMethod: 'shout' } },
      }),
    ],
    [
      'a config without regions',
      JSON.stringify({
        version: 4,
        kind: 'finished',
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, regions: undefined } },
      }),
    ],
    [
      'a config without the territories setting',
      JSON.stringify({
        version: 4,
        kind: 'finished',
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, territories: undefined } },
      }),
    ],
  ])('ignores and removes a stored value with %s', (_, stored) => {
    sessionStorage.setItem(KEY, stored);
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('never throws when storage can’t be used', () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(fail);

    expect(() => keepPendingRound('round-1', result)).not.toThrow();
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    expect(() => clearPendingRound()).not.toThrow();
    expect(() => clearPendingRound('round-1')).not.toThrow();
  });
});

describe('pendingRound: a round being played (ADR 0029)', () => {
  const europe = config('map-click', ['Europe']);
  const asking: RoundState = startRound(
    europe,
    [{ targetId: 'AAA' }, { targetId: 'BBB', options: ['BBB', 'AAA'] }],
    1000,
  );
  const showing = answerQuestion(asking, 'AAA', true, 2000);

  it('gives it back for the same settings, asking or showing an answer', () => {
    keepPlayingRound('round-1', asking);
    expect(playingRoundFor(europe, undefined)).toMatchObject({
      roundId: 'round-1',
      state: asking,
    });
    keepPlayingRound('round-1', showing, 'Ann');
    expect(playingRoundFor(europe, 'ann')).toMatchObject({
      roundId: 'round-1',
      state: showing,
      owner: 'Ann',
    });
  });

  it('gives nothing for other settings, but waits for any start screen', () => {
    keepPlayingRound('round-1', asking);
    expect(playingRoundFor(config('capital', ['Europe']), undefined)).toBeUndefined();
    expect(playingRoundFor(config('map-click', ['Europe'], 'type'), undefined)).toBeUndefined();
    expect(playingRoundFor(config('map-click', ['Europe'], 'pick', true), undefined)).toBe(
      undefined,
    );
    expect(waitingRound(undefined)?.roundId).toBe('round-1');
  });

  it('is only for its player once known; logged out, they still have it', () => {
    keepPlayingRound('round-1', asking, 'Ann');
    expect(waitingRound('bob')).toBeUndefined();
    expect(waitingRound('ANN')?.roundId).toBe('round-1');
    expect(waitingRound(undefined)?.roundId).toBe('round-1');
    dropPendingRoundOwnedBy('ann');
    expect(waitingRound(undefined)).toBeUndefined();
  });

  it('notes when the player left it, and forgets that once it is on screen again', () => {
    keepPlayingRound('round-1', asking);
    markRoundLeft('round-2', 5000);
    expect(waitingRound(undefined)?.leftAt).toBeUndefined();
    markRoundLeft('round-1', 5000);
    expect(waitingRound(undefined)?.leftAt).toBe(5000);
    keepPlayingRound('round-1', asking);
    expect(waitingRound(undefined)?.leftAt).toBeUndefined();
  });

  it('shares the one slot with a finished round', () => {
    keepPlayingRound('round-1', asking);
    // Finishing it: a logged-out player's results replace it, and clearing the round
    // being played then leaves them.
    keepPendingRound('round-1', result);
    clearPlayingRound('round-1');
    expect(pendingRoundFor(result.config, 'ann')?.roundId).toBe('round-1');
    expect(waitingRound(undefined)).toBeUndefined();
    // A new round replaces the results.
    keepPlayingRound('round-2', asking);
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    clearPlayingRound('round-2');
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('leaves no older round behind when storage refuses the new one', () => {
    keepPendingRound('round-1', result);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    keepPlayingRound('round-2', asking);
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('never keeps a finished round as one being played', () => {
    keepPlayingRound('round-1', { ...showing, phase: 'finished', finishedAt: 3000 });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  const stored = (state: unknown, extra: object = {}) =>
    JSON.stringify({ version: 4, kind: 'playing', roundId: 'round-1', state, ...extra });

  it.each([
    ['no questions', stored({ ...asking, questions: [] })],
    ['a question past the end', stored({ ...asking, current: 2 })],
    ['answers that don’t match the question', stored({ ...showing, phase: 'asking' })],
    ['a finished phase', stored({ ...showing, phase: 'finished' })],
    ['a start without a time', stored({ ...asking, startedAt: 'now' })],
    ['a question without a target', stored({ ...asking, questions: [{ options: [] }] })],
    ['a time left that isn’t one', stored(asking, { leftAt: 'later' })],
  ])('ignores and removes a stored round with %s', (_, value) => {
    sessionStorage.setItem(KEY, value);
    expect(waitingRound(undefined)).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});
